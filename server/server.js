require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

// The project root is one level up from server/
const PROJECT_ROOT = path.join(__dirname, '..');

// Middleware
app.use(cors());
app.use(express.json());

// Add headers to allow scripts and connections (fix CSP issues)
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
});

// Serve all static files from the project root
app.use(express.static(PROJECT_ROOT));

// Root route - Serve the main index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'index.html'));
});

// Ugarani convenience redirect - if someone tries /ugarani.html, redirect to new-mahesh
app.get('/ugarani.html', (req, res) => {
    res.redirect('/ugarani/new-mahesh.html');
});

// Ugarani form list page
app.get('/ugarani/', (req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'ugarani', 'index.html'));
});

// Fallback for /ugarani/index.html literal path
app.get('/ugarani/index.html', (req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'ugarani', 'index.html'));
});

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://abrosoffice_db_user:office%4099131@office.ngg4ful.mongodb.net/?appName=office';
mongoose.connect(MONGODB_URI)
    .then(() => console.log('✅ Connected to MongoDB'))
    .catch((err) => console.error('❌ MongoDB Connection Error:', err));

// ==================== SCHEMAS ====================

// meterDataSchema is intentionally flexible to accommodate various meter entry formats,
// including simple lists of numbers or structured objects like meter_r{row}_c{col}
const meterDataSchema = new mongoose.Schema({}, { strict: false });

// Payment details subdocument
const paymentDetailsSchema = new mongoose.Schema({
    bankName: String,
    chequeNo: String,
    paymentReceivedDate: Date,
    receivedAmount: Number,
    skipChequeDetails: Boolean,
    createdAt: { type: Date, default: Date.now }
}, { _id: false });

const billSchema = new mongoose.Schema({
    form: { type: String, required: true, enum: ['new-mahesh', 'nilesh', 'raima'] },
    type: { type: String, required: true, enum: ['combined_data', 'meter_entry', 'challan_data'] },
    userEmail: String,
    userName: String,
    challanDate: String,
    billNo: String,
    challanNo: String,
    lotNo: String,
    rate: String,
    paymentDay: String,
    quality: String,
    partyName: String,
    partyAddress: String,
    gstNo: String,
    broker: String,
    meterData: meterDataSchema, // Flexible schema for meter entries
    totalPieces: Number,
    totalMeters: Number,
    
    // ===== UGARANI PAYMENT TRACKING FIELDS =====
    paymentStatus: { type: String, enum: ['pending', 'overdue', 'paid'], default: 'pending' },
    baseAmount: Number, // Amount before GST
    gstAmount: Number, // GST amount (5%)
    finalAmount: Number, // Amount after GST (what customer owes)
    dueDate: Date, // Calculated from challanDate + paymentDay
    daysOverdue: { type: Number, default: 0 },
    amountDue: Number, // Same as finalAmount, for compatibility with Google Sheets
    paymentDetails: paymentDetailsSchema, // Payment info when marked as paid
    
    timestamp: { type: Date, default: Date.now }
});

const partySchema = new mongoose.Schema({
    form: { type: String, required: true, enum: ['new-mahesh', 'nilesh', 'raima'] },
    name: { type: String, required: true },
    address: String,
    gst: String,
    broker: String,
    updatedAt: { type: Date, default: Date.now }
});

// Compound unique index: one party name per form
partySchema.index({ form: 1, name: 1 }, { unique: true });

const Bill = mongoose.model('Bill', billSchema);
const Party = mongoose.model('Party', partySchema);

// ==================== API ROUTES ====================

// 1. GET last bill/challan numbers for a form (for auto-increment)
app.get('/api/bills/last-numbers', async (req, res) => {
    try {
        const form = req.query.form;
        if (!form) return res.status(400).json({ success: false, message: 'form query param required' });

        // Debug: check raw MongoDB count first
        const rawCount = await mongoose.connection.db.collection('bills').countDocuments({ form });
        console.log(`🔍 DEBUG last-numbers: Raw MongoDB count for form="${form}": ${rawCount}`);

        // Find the latest bill entry for this form (simplified query)
        const lastBillEntry = await Bill.findOne(
            { form, billNo: { $exists: true, $ne: '' } }
        ).sort({ timestamp: -1 });

        // Find the latest challan entry for this form (simplified query)
        const lastChallanEntry = await Bill.findOne(
            { form, challanNo: { $exists: true, $ne: '' } }
        ).sort({ timestamp: -1 });

        console.log(`🔍 DEBUG last-numbers: lastBillEntry=${JSON.stringify(lastBillEntry?.billNo)}, lastChallanEntry=${JSON.stringify(lastChallanEntry?.challanNo)}`);

        const lastBillNumber = parseInt(lastBillEntry?.billNo) || 0;
        const lastChallanNumber = parseInt(lastChallanEntry?.challanNo) || 0;

        console.log(`📊 Last numbers for ${form}: bill=${lastBillNumber}, challan=${lastChallanNumber}`);
        res.json({ success: true, lastBillNumber, lastChallanNumber });
    } catch (error) {
        console.error('❌ Error getting last numbers:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Helper function to calculate total meters and pieces from meterData
const calculateMeterTotals = (meterData) => {
    let totalMeters = 0;
    let totalPieces = 0;

    if (meterData && typeof meterData === 'object') {
        for (const value of Object.values(meterData)) {
            // This handles both simple arrays of numbers and objects like { meter_r1_c1: 123.45 }
            if (typeof value === 'number') {
                totalMeters += value;
                totalPieces++;
            } else if (typeof value === 'object' && value !== null) {
                // If meterData contains nested objects (e.g., for rows/columns), iterate them
                for (const nestedValue of Object.values(value)) {
                    if (typeof nestedValue === 'number') {
                        totalMeters += nestedValue;
                        totalPieces++;
                    }
                }
            }
        }
    }
    return { totalMeters: parseFloat(totalMeters.toFixed(2)), totalPieces };
};

// 2. Submit a Bill/Challan/Meter entry
app.post('/api/bills', async (req, res) => {
    try {
        console.log('📥 Received bill submission:', req.body.type, '| form:', req.body.form);

        // Validate form field
        const validForms = ['new-mahesh', 'nilesh', 'raima'];
        if (!req.body.form || !validForms.includes(req.body.form)) {
            return res.status(400).json({ success: false, message: 'Invalid or missing form field. Must be: new-mahesh, nilesh, or raima' });
        }

        const { totalMeters, totalPieces } = calculateMeterTotals(req.body.meterData);

        const newBill = new Bill({
            ...req.body,
            totalPieces: req.body.totalPieces || totalPieces,
            totalMeters: req.body.totalMeters || totalMeters
        });

        await newBill.save();
        console.log(`✅ Saved ${req.body.form}/${req.body.type}. ID: ${newBill._id}`);

        res.status(201).json({
            success: true,
            message: 'Data saved to MongoDB successfully',
            id: newBill._id,
            data: newBill
        });
    } catch (error) {
        console.error('❌ Error saving to MongoDB:', error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
});

// 3. Get all bills for a form (history tab)
app.get('/api/bills', async (req, res) => {
    try {
        const form = req.query.form;

        // Debug: check raw MongoDB count first
        const rawQuery = form ? { form } : {};
        const rawCount = await mongoose.connection.db.collection('bills').countDocuments(rawQuery);
        console.log(`🔍 DEBUG get-bills: Raw MongoDB count for form="${form || 'ALL'}": ${rawCount}`);

        // Simplified query - find all bills for this form
        const query = form ? { form } : {};

        const bills = await Bill.find(query)
            .sort({ timestamp: -1 })
            .limit(200); // limit to last 200 records

        console.log(`📋 Returning ${bills.length} bills for form="${form || 'ALL'}"`);
        res.json({ success: true, count: bills.length, bills });
    } catch (error) {
        console.error('❌ Error getting bills:', error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
});

// 4. Get a single bill by ID
app.get('/api/bills/:id', async (req, res) => {
    try {
        const bill = await Bill.findById(req.params.id);
        if (!bill) return res.status(404).json({ success: false, message: 'Bill not found' });
        res.json({ success: true, bill });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
});

// 5. Delete a bill (optional, for admin use)
app.delete('/api/bills/:id', async (req, res) => {
    try {
        await Bill.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Bill deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// 6. POST endpoint for Challan data
app.post('/api/challan', async (req, res) => {
    try {
        console.log('📥 Received challan submission | form:', req.body.form);

        const validForms = ['new-mahesh', 'nilesh', 'raima'];
        if (!req.body.form || !validForms.includes(req.body.form)) {
            return res.status(400).json({ success: false, message: 'Invalid or missing form field. Must be: new-mahesh, nilesh, or raima' });
        }

        const d = req.body;

        // Convert array to object for meterData to avoid Cast to Embedded error
        let meterDataObject = {};
        if (Array.isArray(d.meters)) {
            let idx = 0;
            for (let c = 1; c <= 6; c++) {
                for (let r = 1; r <= 12; r++) {
                    if (idx < d.meters.length) {
                        meterDataObject[`meter_r${r}_c${c}`] = d.meters[idx] || 0;
                        idx++;
                    }
                }
            }
        }

        const { totalMeters, totalPieces } = calculateMeterTotals(meterDataObject);

        const newChallan = new Bill({
            form: d.form,
            type: 'challan_data',
            challanDate: d.date,
            billNo: d.bill_no,
            challanNo: d.challan_no,
            partyName: d.party_name,
            partyAddress: d.party_address,
            gstNo: d.gstin,
            quality: d.quality,
            rate: d.rate,
            broker: d.broker,
            lotNo: d.lot_no,
            paymentDay: d.payment_days,
            meterData: meterDataObject,
            totalPieces: d.total_taka || totalPieces,
            totalMeters: d.total_meters || totalMeters
        });

        await newChallan.save();
        console.log(`✅ Saved challan for ${req.body.form}. ID: ${newChallan._id}`);

        res.status(201).json({
            success: true,
            message: 'Challan data saved to MongoDB successfully',
            id: newChallan._id,
            challan: newChallan
        });
    } catch (error) {
        console.error('❌ Error saving challan to MongoDB:', error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
});

// 7. GET endpoint for a single Challan by ID
app.get('/api/challan/:id', async (req, res) => {
    try {
        // Find by ID regardless of type (could be challan_data or combined_data)
        const challan = await Bill.findById(req.params.id);
        if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });

        const c = challan;

        // Reconstruct the meters array from meterData
        let metersArray = Array(72).fill(0);
        if (c.meterData) {
            // Note: Data is saved and populated natively in an object with 'meter_rX_cY'
            let idx = 0;
            for (let col = 1; col <= 6; col++) {
                for (let row = 1; row <= 12; row++) {
                    const val = c.meterData[`meter_r${row}_c${col}`] || 0;
                    metersArray[idx++] = val;
                }
            }
        }

        const responseData = {
            _id: c._id,
            challan: 1,
            party_name: c.partyName || '',
            party_address: c.partyAddress || '',
            date: c.challanDate || '',
            challan_no: c.challanNo || '',
            bill_no: c.billNo || '',
            quality: c.quality || '',
            gstin: c.gstNo || '',
            rate: c.rate || '',
            broker: c.broker || '',
            lot_no: c.lotNo || '',
            payment_days: c.paymentDay || '',
            meters: metersArray,
            total_taka: c.totalPieces?.toString() || '0',
            total_meters: c.totalMeters?.toString() || '0'
        };

        res.json({ success: true, challan: responseData });
    } catch (error) {
        console.error('❌ Error fetching challan:', error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
});

// 8. Get all parties for a form (autocomplete)
app.get('/api/parties', async (req, res) => {
    try {
        const form = req.query.form;
        if (!form) return res.status(400).json({ success: false, message: 'form query param required' });

        const parties = await Party.find({ form }).sort({ name: 1 });
        res.json({ success: true, parties });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// 9. Save / upsert a party record
app.post('/api/parties', async (req, res) => {
    try {
        const { form, name, address, gst, broker } = req.body;
        if (!form || !name) return res.status(400).json({ success: false, message: 'form and name are required' });

        const party = await Party.findOneAndUpdate(
            { form, name },
            { form, name, address, gst, broker, updatedAt: new Date() },
            { upsert: true, new: true }
        );

        console.log(`✅ Party saved: ${name} for ${form}`);
        res.json({ success: true, party });
    } catch (error) {
        console.error('❌ Error saving party:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ==================== UGARANI ROUTES (Payment Tracking) ====================

// Helper: Calculate overdue status
const calculateOverdueStatus = (bill) => {
    if (bill.paymentStatus === 'paid') return { status: 'paid', daysOverdue: 0 };
    
    if (!bill.dueDate) return { status: 'pending', daysOverdue: 0 };
    
    const today = new Date();
    const dueDate = new Date(bill.dueDate);
    
    if (today > dueDate) {
        const daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
        return { status: 'overdue', daysOverdue };
    }
    
    return { status: 'pending', daysOverdue: 0 };
};

// Helper: Format bill for Ugarani display
const formatBillForUgarani = (bill, index) => {
    const { status, daysOverdue } = calculateOverdueStatus(bill);
    
    // Calculate amounts if not present
    const totalMeters = bill.totalMeters || 0;
    const ratePerMeter = parseFloat(bill.rate) || 0;
    const baseAmount = bill.baseAmount || (totalMeters * ratePerMeter);
    const gstPercentage = 5; // 5% GST
    const gstAmount = bill.gstAmount || (baseAmount * gstPercentage / 100);
    const finalAmount = bill.finalAmount || (baseAmount + gstAmount);
    
    return {
        id: bill._id.toString(),  // Use MongoDB _id for unique identification
        rowIndex: index,
        billNo: bill.billNo,
        challanNo: bill.challanNo,
        partyName: bill.partyName,
        partyAddress: bill.partyAddress,
        amount: finalAmount,
        baseAmount: baseAmount,
        gstAmount: gstAmount,
        totalWithGst: baseAmount + gstAmount,
        totalMeters: totalMeters,
        ratePerMeter: ratePerMeter,
        billDate: bill.challanDate,
        dueDate: bill.dueDate ? bill.dueDate.toISOString().split('T')[0] : null,
        paymentDay: bill.paymentDay,
        status: status,
        daysOverdue: daysOverdue,
        quality: bill.quality,
        gstNo: bill.gstNo,
        broker: bill.broker,
        paidDate: bill.paymentDetails?.paymentReceivedDate ? 
            bill.paymentDetails.paymentReceivedDate.toISOString().split('T')[0] : null,
        paymentDetails: bill.paymentDetails || null,
        uniqueId: `${bill.billNo}_${bill.challanDate}`
    };
};

// 10. GET Ugarani data - Get all pending/overdue/paid bills for a form
app.get('/api/ugarani/bills', async (req, res) => {
    try {
        const form = req.query.form;
        const status = req.query.status; // Optional filter: pending, overdue, paid
        
        if (!form) return res.status(400).json({ success: false, message: 'form query param required' });

        console.log(`📊 Ugarani: Getting bills for ${form}${status ? `, status: ${status}` : ''}`);

        // Find bills - only get 'challan_data' type or bills with payment tracking enabled
        let query = { form, type: 'challan_data' };
        
        if (status && ['pending', 'overdue', 'paid'].includes(status)) {
            query.paymentStatus = status;
        }

        const bills = await Bill.find(query).sort({ challanDate: -1, billNo: -1 }).limit(500);
        
        console.log(`✅ Found ${bills.length} bills for Ugarani`);

        // Format bills for Ugarani display
        const ugaraniData = bills.map((bill, index) => formatBillForUgarani(bill, index + 1));

        res.json({ success: true, count: bills.length, data: ugaraniData });
    } catch (error) {
        console.error('❌ Error getting Ugarani bills:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 11. GET Ugarani summary stats
app.get('/api/ugarani/summary', async (req, res) => {
    try {
        const form = req.query.form;
        if (!form) return res.status(400).json({ success: false, message: 'form query param required' });

        console.log(`📊 Ugarani: Getting summary for ${form}`);

        // Get all bills for this form
        const bills = await Bill.find({ form, type: 'challan_data' });

        // Calculate stats
        let totalPending = 0;
        let overdueAmount = 0;
        let totalBills = 0;
        let paidThisMonth = 0;
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        bills.forEach(bill => {
            const { status, daysOverdue } = calculateOverdueStatus(bill);
            const amount = bill.finalAmount || 0;

            if (status !== 'paid') {
                totalPending += amount;
            }

            if (status === 'overdue') {
                overdueAmount += amount;
            }

            totalBills++;

            if (status === 'paid' && bill.paymentDetails?.paymentReceivedDate) {
                const paidDate = new Date(bill.paymentDetails.paymentReceivedDate);
                if (paidDate.getMonth() === currentMonth && paidDate.getFullYear() === currentYear) {
                    paidThisMonth += amount;
                }
            }
        });

        const summary = {
            totalPending,
            overdueAmount,
            totalBills,
            paidThisMonth,
            totalProcessed: totalPending + paidThisMonth
        };

        console.log(`✅ Summary: Pending=₹${totalPending}, Overdue=₹${overdueAmount}, Bills=${totalBills}`);
        res.json({ success: true, summary });
    } catch (error) {
        console.error('❌ Error getting Ugarani summary:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 12. POST - Mark bill as paid (update payment status)
app.post('/api/ugarani/payment', async (req, res) => {
    try {
        const { billId, paymentDetails } = req.body;
        if (!billId || !paymentDetails) {
            return res.status(400).json({ success: false, message: 'billId and paymentDetails required' });
        }

        console.log(`💰 Marking bill ${billId} as paid`);

        // Convert billId to MongoDB ObjectId
        const ObjectId = require('mongoose').Types.ObjectId;
        let query = {};
        
        try {
            // Try to use as MongoDB ObjectId
            query = { _id: new ObjectId(billId) };
        } catch (e) {
            // If not a valid ObjectId, search by billNo
            query = { billNo: billId };
        }

        const updateData = {
            paymentStatus: 'paid',
            daysOverdue: 0,
            paymentDetails: {
                bankName: paymentDetails.bankName || '',
                chequeNo: paymentDetails.chequeNo || '',
                paymentReceivedDate: new Date(paymentDetails.paymentReceivedDate),
                receivedAmount: parseFloat(paymentDetails.totalReceivedAmount) || 0,
                skipChequeDetails: paymentDetails.skipChequeDetails || false,
                createdAt: new Date()
            }
        };

        const bill = await Bill.findOneAndUpdate(query, updateData, { new: true });
        
        if (!bill) {
            return res.status(404).json({ success: false, message: `Bill ${billId} not found` });
        }

        console.log(`✅ Bill marked as paid: Bill#${bill.billNo}`);
        res.json({ success: true, message: 'Payment recorded successfully', bill });
    } catch (error) {
        console.error('❌ Error updating payment:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 13. POST - Mark multiple bills as paid
app.post('/api/ugarani/payment-batch', async (req, res) => {
    try {
        const { billIds, paymentDate } = req.body;
        if (!billIds || !Array.isArray(billIds)) {
            return res.status(400).json({ success: false, message: 'billIds array required' });
        }

        console.log(`💰 Marking ${billIds.length} bills as paid`);

        const ObjectId = require('mongoose').Types.ObjectId;
        const objectIds = billIds.map(id => {
            try {
                return new ObjectId(id);
            } catch (e) {
                return null;  // Skip invalid ObjectIds
            }
        }).filter(id => id !== null);

        const updateData = {
            paymentStatus: 'paid',
            daysOverdue: 0,
            paymentDetails: {
                paymentReceivedDate: new Date(paymentDate || new Date()),
                createdAt: new Date()
            }
        };

        const result = await Bill.updateMany(
            { _id: { $in: objectIds } },
            updateData
        );

        console.log(`✅ Updated ${result.modifiedCount} bills`);
        res.json({ 
            success: true, 
            message: `${result.modifiedCount} bills marked as paid`,
            modifiedCount: result.modifiedCount
        });
    } catch (error) {
        console.error('❌ Error batch updating payments:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 14. DELETE - Delete a bill
app.delete('/api/ugarani/bills/:billId', async (req, res) => {
    try {
        const billId = req.params.billId;
        console.log(`🗑️ Deleting bill: ${billId}`);

        const ObjectId = require('mongoose').Types.ObjectId;
        let query = {};
        
        try {
            // Try to use as MongoDB ObjectId
            query = { _id: new ObjectId(billId) };
        } catch (e) {
            // If not a valid ObjectId, search by billNo
            query = { billNo: billId };
        }

        const bill = await Bill.findOneAndDelete(query);
        if (!bill) {
            return res.status(404).json({ success: false, message: `Bill ${billId} not found` });
        }

        console.log(`✅ Deleted bill: ${bill.billNo}`);
        res.json({ success: true, message: `Bill ${bill.billNo} deleted successfully` });
    } catch (error) {
        console.error('❌ Error deleting bill:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 15. DELETE - Delete multiple bills
app.post('/api/ugarani/bills-delete-batch', async (req, res) => {
    try {
        const { billIds } = req.body;
        if (!billIds || !Array.isArray(billIds)) {
            return res.status(400).json({ success: false, message: 'billIds array required' });
        }

        console.log(`🗑️ Deleting ${billIds.length} bills`);

        const ObjectId = require('mongoose').Types.ObjectId;
        const objectIds = billIds.map(id => {
            try {
                return new ObjectId(id);
            } catch (e) {
                return null;  // Skip invalid ObjectIds
            }
        }).filter(id => id !== null);

        const result = await Bill.deleteMany({ _id: { $in: objectIds } });

        console.log(`✅ Deleted ${result.deletedCount} bills`);
        res.json({ 
            success: true, 
            message: `${result.deletedCount} bills deleted`,
            deletedCount: result.deletedCount
        });
    } catch (error) {
        console.error('❌ Error batch deleting bills:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 16. POST - Clean up duplicate bills (keep first, delete rest)
app.post('/api/ugarani/cleanup-duplicates', async (req, res) => {
    try {
        const { form } = req.body;
        if (!form) return res.status(400).json({ success: false, message: 'form is required' });

        console.log(`🧹 Cleaning up duplicates for ${form}`);

        const bills = await Bill.find({ form, type: 'challan_data' }).sort({ timestamp: 1 });
        const seenBillNumbers = new Set();
        const billIdsToDelete = [];

        bills.forEach(bill => {
            if (!bill.billNo) {
                billIdsToDelete.push(bill._id);
            } else if (seenBillNumbers.has(bill.billNo)) {
                billIdsToDelete.push(bill._id);
                console.log(`🗑️ Duplicate found: ${bill.billNo}`);
            } else {
                seenBillNumbers.add(bill.billNo);
            }
        });

        if (billIdsToDelete.length === 0) {
            console.log('✅ No duplicates found');
            return res.json({ success: true, message: 'No duplicates found', deletedCount: 0 });
        }

        const result = await Bill.deleteMany({ _id: { $in: billIdsToDelete } });
        console.log(`✅ Deleted ${result.deletedCount} duplicate/empty bills`);
        
        res.json({ 
            success: true, 
            message: `Deleted ${result.deletedCount} duplicate bills`,
            deletedCount: result.deletedCount
        });
    } catch (error) {
        console.error('❌ Error cleaning duplicates:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 17. GET - Search bills by party name or bill number
app.get('/api/ugarani/search', async (req, res) => {
    try {
        const { form, query } = req.query;
        if (!form || !query) {
            return res.status(400).json({ success: false, message: 'form and query params required' });
        }

        console.log(`🔍 Searching bills for ${form} with query: "${query}"`);

        const bills = await Bill.find({
            form,
            type: 'challan_data',
            $or: [
                { partyName: { $regex: query, $options: 'i' } },
                { billNo: { $regex: query, $options: 'i' } },
                { challanNo: { $regex: query, $options: 'i' } }
            ]
        }).sort({ challanDate: -1 }).limit(100);

        const results = bills.map((bill, index) => formatBillForUgarani(bill, index + 1));
        console.log(`✅ Found ${results.length} matching bills`);
        
        res.json({ success: true, count: results.length, data: results });
    } catch (error) {
        console.error('❌ Error searching bills:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});


// Start Server
app.listen(PORT, '0.0.0.0', () => {
    console.log(`
🚀 Server is running!
🔗 Local:            http://localhost:${PORT}
🔗 Network (Docker): http://0.0.0.0:${PORT}
    `);
});
