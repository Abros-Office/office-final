const fs = require('fs');
const path = require('path');

const baseDir = __dirname;
const billChallanDir = path.join(baseDir, 'bill-challan');

const masterChallanPath = path.join(billChallanDir, 'new-mahesh', 'challan.html');
const masterBillPath = path.join(billChallanDir, 'raima', 'bill.html');

const masterChallanHTML = fs.readFileSync(masterChallanPath, 'utf8');
const masterBillHTML = fs.readFileSync(masterBillPath, 'utf8');

const companies = [
    {
        id: 'new-mahesh',
        name: 'New Mahesh Enterprise',
        gstin: '24AWNPP3544P1ZU',
        address: 'Plot No.93, Hari Om  Ind. Society-2, Bamroli, Surat.'
    },
    {
        id: 'nilesh',
        name: 'Nilesh Enterprise',
        gstin: '24BAYPP4689P1ZB',
        address: 'Plot No. 93, Hari Om Ind. Society-2, Bamroli, Surat'
    },
    {
        id: 'raima',
        name: 'Raima Fab',
        gstin: '', // Leave blank or remove
        address: 'A-526, Parmukh Park Society, Udhna-Navsari Main Road, Bhedvad Gam, Surat'
    }
];

companies.forEach(company => {
    // === GENERATE CHALLAN ===
    let challanHTML = masterChallanHTML;

    // Reverse possible previous overwriting in the master in memory
    challanHTML = challanHTML.replace(/New Mahesh Enterprise/g, 'MASTER_NAME');
    challanHTML = challanHTML.replace(/Nilesh Enterprise/g, 'MASTER_NAME');
    challanHTML = challanHTML.replace(/Raima Fab/g, 'MASTER_NAME');
    challanHTML = challanHTML.replace(/GSTIN:.*?([<]+)/g, 'GSTIN: MASTER_GST$1'); // Handle GSTIN specifically
    challanHTML = challanHTML.replace(/A-525, Parmukh Park Society, Udhna-Navsari Main Road, Bhedvad Gam, Surat/g, "MASTER_ADDRESS");
    challanHTML = challanHTML.replace(/A-526, Parmukh Park Society, Udhna-Navsari Main Road, Bhedvad Gam, Surat/g, "MASTER_ADDRESS");
    challanHTML = challanHTML.replace(/Plot No. 93, Hari Om Ind. Society-2, Bamroli, Surat/g, "MASTER_ADDRESS");

    // Now replace with this company
    challanHTML = challanHTML.replace(/MASTER_NAME/g, company.name);
    challanHTML = challanHTML.replace(/MASTER_ADDRESS/g, company.address || "");
    if (company.gstin) {
        challanHTML = challanHTML.replace(/GSTIN: MASTER_GST/g, `GSTIN: ${company.gstin}`);
    } else {
        challanHTML = challanHTML.replace(/GSTIN: MASTER_GST/g, `GSTIN: `);
    }

    fs.writeFileSync(path.join(billChallanDir, company.id, 'challan.html'), challanHTML, 'utf8');


    // === GENERATE BILL ===
    let billHTML = masterBillHTML;

    // Reverse possible previous overwriting
    billHTML = billHTML.replace(/New Mahesh Enterprise/g, 'MASTER_NAME');
    billHTML = billHTML.replace(/Nilesh Enterprise/g, 'MASTER_NAME');
    billHTML = billHTML.replace(/Raima Fab/g, 'MASTER_NAME');
    billHTML = billHTML.replace(/GSTIN:\s*[A-Z0-9]*\s*([<]+)/g, 'GSTIN: MASTER_GST$1');
    billHTML = billHTML.replace(/A-525, Parmukh Park Society, Udhna-Navsari Main Road, Bhedvad Gam, Surat/g, "MASTER_ADDRESS");
    billHTML = billHTML.replace(/A-526, Parmukh Park Society, Udhna-Navsari Main Road, Bhedvad Gam, Surat/g, "MASTER_ADDRESS");
    billHTML = billHTML.replace(/Plot No. 93, Hari Om Ind. Society-2, Bamroli, Surat/g, "MASTER_ADDRESS");

    // Replace Name globally
    billHTML = billHTML.replace(/MASTER_NAME/g, company.name);
    billHTML = billHTML.replace(/MASTER_ADDRESS/g, company.address || "");

    // Replace GSTIN
    if (company.gstin) {
        billHTML = billHTML.replace(/GSTIN: MASTER_GST/g, `GSTIN: ${company.gstin}`);
    } else {
        billHTML = billHTML.replace(/GSTIN: MASTER_GST/g, `GSTIN: `);
    }

    fs.writeFileSync(path.join(billChallanDir, company.id, 'bill.html'), billHTML, 'utf8');

    console.log(`Generated HTML for ${company.name}`);
});

console.log('All files generated successfully.');
