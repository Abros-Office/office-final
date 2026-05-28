const fs = require('fs');
const path = require('path');

const baseDir = __dirname;
const billChallanDir = path.join(baseDir, 'bill-challan');

const filesToFormat = [
    { type: 'bill', path: path.join(billChallanDir, 'nilesh', 'Nilesh Bill.html') },
    { type: 'bill', path: path.join(billChallanDir, 'new-mahesh', 'New Mahesh Bill.html') },
    { type: 'challan', path: path.join(billChallanDir, 'nilesh', 'Nilesh Challan.html') },
    { type: 'challan', path: path.join(billChallanDir, 'raima', 'Raima Challan.html') },
];

const printCss = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Arimo:ital,wght@0,400..700;1,400..700&display=swap" rel="stylesheet">
<style>
    body { font-family: 'Arimo', Arial, sans-serif !important; }
    @media print {
        @page { margin: 0; size: A4 portrait; }
        body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .print-btn-container { display: none !important; }
        .row-header-wrapper, .column-headers-background, .row-headers-background, .freezebar-origin-ltr { display: none !important; }
        .ritz.grid-container { width: 100% !important; margin: 0 auto; padding-top: 20px; box-shadow: none; }
        .waffle { margin: 0 auto; border-collapse: collapse; }
        .page-break { page-break-before: always; }
    }
    .print-btn-container { text-align: center; margin: 20px auto; display: flex; gap: 12px; justify-content: center; }
    .print-btn { padding: 12px 32px; background: linear-gradient(135deg, #1e40af, #1e3a8a); color: white; border: none; border-radius: 10px; font-size: 16px; font-weight: 600; cursor: pointer; box-shadow: 0 4px 14px rgba(30, 64, 175, 0.35); transition: all 0.2s; font-family: 'Inter', Arial, sans-serif; }
    .print-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(30, 64, 175, 0.45); }
    .print-btn.secondary { background: linear-gradient(135deg, #6b7280, #4b5563); box-shadow: 0 4px 14px rgba(107, 114, 128, 0.35); }
    .print-btn.secondary:hover { box-shadow: 0 6px 20px rgba(107, 114, 128, 0.45); }
</style>
`;

const billScript = `
<!-- Print Button -->
<div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">🖨️ Print Bill</button>
    <button class="print-btn secondary" onclick="window.close()">✕ Close</button>
</div>
<script>
    function numberToIndianWords(num) {
        if (num === 0) return 'Zero';
        if (num < 0) return 'Minus ' + numberToIndianWords(-num);
        const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        function twoDigits(n) { if (n < 20) return ones[n]; return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''); }
        function threeDigits(n) { if (n >= 100) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + twoDigits(n % 100) : ''); return twoDigits(n); }
        let result = '';
        const crore = Math.floor(num / 10000000); num %= 10000000;
        const lakh = Math.floor(num / 100000); num %= 100000;
        const thousand = Math.floor(num / 1000); num %= 1000;
        const remainder = num;
        if (crore) result += threeDigits(crore) + ' Crore ';
        if (lakh) result += twoDigits(lakh) + ' Lakh ';
        if (thousand) result += twoDigits(thousand) + ' Thousand ';
        if (remainder) result += threeDigits(remainder);
        return result.trim();
    }

    window.onload = function () {
        const params = new URLSearchParams(window.location.search);
        if (!params.toString()) return;

        const tds = document.querySelectorAll('td');
        
        function updateNextSibling(label, val) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === label) {
                    let next = tds[i].nextElementSibling;
                    while (next && next.innerText.trim() === '') next = next.nextElementSibling;
                    if (next) next.innerText = val;
                }
            }
        }

        // Fill basic fields
        if (params.get('invoiceDate')) updateNextSibling('Invoice Date:', params.get('invoiceDate'));
        if (params.get('invoiceNo')) updateNextSibling('Invoice No:', params.get('invoiceNo'));
        if (params.get('challanNo')) updateNextSibling('Challan No:', params.get('challanNo'));
        if (params.get('lotNo')) updateNextSibling('Lot No:', params.get('lotNo'));
        if (params.get('partyGst')) updateNextSibling('Party GST:', params.get('partyGst'));
        if (params.get('brokerName')) updateNextSibling('Broker:', params.get('brokerName'));

        // Party Name & Address
        if (params.get('partyName')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === 'BILLED TO') {
                    // Party name is usually in the row below
                    const nextRow = tds[i].parentElement.nextElementSibling;
                    if (nextRow) {
                        const nextCells = nextRow.querySelectorAll('td');
                        for (let j=0; j<nextCells.length; j++) {
                            if (nextCells[j].colSpan > 3 && nextCells[j].innerText.trim() === 'Sample Party') {
                                nextCells[j].innerText = params.get('partyName');
                            }
                        }
                    }
                }
            }
        }
        if (params.get('partyAddress')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === 'Sample Address') {
                    tds[i].innerText = params.get('partyAddress');
                }
            }
        }

        // Table Data
        if (params.get('qualityName')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === 'siffon' || tds[i].innerText.trim() === 'Quality Name') {
                    if (tds[i].innerText.trim() === 'siffon') tds[i].innerText = params.get('qualityName');
                }
            }
        }
        if (params.get('hsnCode')) {
             for (let i = 0; i < tds.length; i++) {
                 // The cell after "siffon" is HSN
                 if (tds[i].innerText.trim() === params.get('qualityName') || tds[i].innerText.trim() === 'siffon') {
                     const next = tds[i].nextElementSibling;
                     if (next && next.innerText.trim() === '') next.innerText = params.get('hsnCode');
                 }
             }
        }

        const totalPieces = params.get('totalPieces');
        const totalMeters = params.get('totalMeters');
        const rate = parseFloat(params.get('rateText') || 0);

        for (let i = 0; i < tds.length; i++) {
            if (tds[i].innerText.trim() === '72') tds[i].innerText = totalPieces || '0';
            if (tds[i].innerText.trim() === '72.00') tds[i].innerText = parseFloat(totalMeters || 0).toFixed(2);
            if (tds[i].innerText.trim() === '45.00') tds[i].innerText = rate.toFixed(2);
        }

        // Calculations
        const amount = (parseFloat(totalMeters) || 0) * rate;
        updateNextSibling('Discounted Amount:', '0.00');

        for (let i = 0; i < tds.length; i++) {
            if (tds[i].innerText.trim() === 'Less') {
                let next = tds[i].nextElementSibling;
                while (next && next.innerText.trim() === '') next = next.nextElementSibling;
                if (next) next.innerText = '0.00';
            }
        }

        const partyGst = params.get('partyGst') || '';
        const isInterState = partyGst && !partyGst.startsWith('24');
        let sgst = 0, cgst = 0, igst = 0;

        if (isInterState) {
            igst = amount * 0.05;
            updateNextSibling('IGST Amount', '5.0%');
            updateNextSibling('SGST Amount', '0.0%');
            updateNextSibling('CGST Amount', '0.0%');
        } else if (partyGst) {
            sgst = amount * 0.025;
            cgst = amount * 0.025;
            updateNextSibling('SGST Amount', '2.5%');
            updateNextSibling('CGST Amount', '2.5%');
            updateNextSibling('IGST Amount', '0.0%');
        } else {
            updateNextSibling('SGST Amount', '0.0%');
            updateNextSibling('CGST Amount', '0.0%');
            updateNextSibling('IGST Amount', '0.0%');
        }

        // Set Computed Values
        // Finding the amount column cells is tricky, they are right-aligned. We'll find by the default 3240.00 etc
        for (let i = 0; i < tds.length; i++) {
            if (tds[i].innerText.trim() === '3240.00') tds[i].innerText = amount.toFixed(2);
            if (tds[i].innerText.trim() === '81.00') tds[i].innerText = (tds[i].previousElementSibling && tds[i].previousElementSibling.innerText.trim() === '2.5%') ? sgst.toFixed(2) : cgst.toFixed(2);
        }
        
        // Sum of Amount
        const sumAmount = amount + sgst + cgst + igst;
        const roundedSum = Math.round(sumAmount);
        const roundOff = roundedSum - sumAmount;

        for (let i = 0; i < tds.length; i++) {
            if (tds[i].innerText.trim() === 'Sum of Amount') {
                let next = tds[i].nextElementSibling;
                while (next && next.innerText.trim() === '') next = next.nextElementSibling;
                if (next) next.innerText = sumAmount.toFixed(2);
            }
            if (tds[i].innerText.trim() === 'Round off (- +)') {
                let next = tds[i].nextElementSibling;
                while (next && next.innerText.trim() === '') next = next.nextElementSibling;
                if (next) next.innerText = roundOff > 0 ? '+' + roundOff.toFixed(2) : roundOff.toFixed(2);
            }
            if (tds[i].innerText.trim() === 'Total Amount:') {
                let next = tds[i].nextElementSibling;
                while (next && next.innerText.trim() === '') next = next.nextElementSibling;
                if (next) next.innerText = roundedSum.toFixed(2);
            }
            if (tds[i].innerText.trim() === 'Amount In Words:') {
                let next = tds[i].nextElementSibling;
                if (next) {
                    try { next.innerText = numberToIndianWords(roundedSum) + ' Only'; } catch(e){}
                }
            }
        }

        // Due Date
        if (params.get('paymentDay')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.includes('Payment Within')) {
                    tds[i].innerText = 'Payment Within ' + params.get('paymentDay') + ' Days';
                }
                if (tds[i].innerText.trim() === 'Due Date:') {
                    const invoiceDateStr = params.get('invoiceDate');
                    if (invoiceDateStr) {
                        const parts = invoiceDateStr.split('/');
                        if (parts.length === 3) {
                            const date = new Date(parts[2], parts[1] - 1, parts[0]);
                            date.setDate(date.getDate() + parseInt(params.get('paymentDay')));
                            let next = tds[i].nextElementSibling;
                            if (next) next.innerText = date.getDate().toString().padStart(2, '0') + '/' + (date.getMonth() + 1).toString().padStart(2, '0') + '/' + date.getFullYear();
                        }
                    }
                }
            }
        }

        if (params.get('autoprint') === 'true') {
            setTimeout(() => window.print(), 1000);
        }
    }
</script>
`;

const challanScript = `
<!-- Print Button -->
<div class="print-btn-container">
    <button class="print-btn" onclick="window.print()">🖨️ Print Challan</button>
    <button class="print-btn secondary" onclick="window.close()">✕ Close</button>
</div>
<script>
    window.onload = function () {
        const params = new URLSearchParams(window.location.search);
        if (!params.toString()) return;

        const tds = document.querySelectorAll('td');

        // Party Name & Address
        if (params.get('partyName')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === 'Party Details') {
                    const row = tds[i].closest('tr');
                    const cells = row.querySelectorAll('td');
                    for (let j = 0; j < cells.length; j++) {
                        if (cells[j].classList.contains('s10') && cells[j].innerText.trim() === '') {
                            cells[j].innerText = params.get('partyName');
                            break;
                        }
                    }
                }
            }
        }
        if (params.get('partyAddress')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === 'Sample Address') tds[i].innerText = params.get('partyAddress');
            }
        }

        const fieldsMap = {
            'Date:': params.get('invoiceDate'),
            'Challan No:': params.get('challanNo'),
            'Quallity:': params.get('qualityName'),
            'Rate:': params.get('rateText') ? parseFloat(params.get('rateText')).toFixed(2) : null,
            'Lot No:': params.get('lotNo'),
            'Party GST:': params.get('partyGst'),
            'Broker:': params.get('brokerName')
        };

        for (const [label, value] of Object.entries(fieldsMap)) {
            if (!value) continue;
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.trim() === label || tds[i].innerText.replace('Party GST:', '').trim() === '') {
                    // special hack for party gst because it's merged sometimes
                    if (tds[i].innerText.trim() === label) {
                        let next = tds[i].nextElementSibling;
                        if (next) next.innerText = value;
                    }
                }
            }
        }
        
        for (let i=0; i<tds.length; i++) {
            if (tds[i].innerText.trim() === 'Sample GST') tds[i].innerText = params.get('partyGst') || '';
            if (tds[i].innerText.trim() === 'Sample Broker') tds[i].innerText = params.get('brokerName') || '';
        }

        if (params.get('paymentDay')) {
            for (let i = 0; i < tds.length; i++) {
                if (tds[i].innerText.includes('Payment Within')) tds[i].innerText = 'Payment Within ' + params.get('paymentDay') + ' Days';
            }
        }

        const totalPieces = params.get('totalPieces');
        const totalMeters = params.get('totalMeters');
        for (let i = 0; i < tds.length; i++) {
            if (tds[i].innerText.trim() === '72') {
                if (tds[i - 1] && tds[i - 1].innerText.includes('Total')) {
                     if (totalPieces) tds[i].innerText = totalPieces;
                }
            }
            if (tds[i].innerText.trim() === '72.00') {
                 if (totalMeters) tds[i].innerText = totalMeters;
            }
        }

        const columns = 6;
        const rowsPerCol = 12;

        for (let col = 0; col < columns; col++) {
            for (let row = 0; row < rowsPerCol; row++) {
                const pieceNum = col * rowsPerCol + row + 1;
                const meterVal = params.get('m' + pieceNum);
                if (meterVal) {
                    for (let i = 0; i < tds.length; i++) {
                        if (tds[i].innerText.trim() === pieceNum.toString() && !tds[i].classList.contains('s40')) {
                            // Check if next sibling is the meter val cell
                            const meterTd = tds[i].nextElementSibling;
                            if (meterTd && meterTd.innerText.trim() === '1.00') {
                                meterTd.innerText = parseFloat(meterVal).toFixed(2);
                            }
                        }
                    }
                }
            }
        }

        if (params.get('autoprint') === 'true') setTimeout(() => window.print(), 1000);
    };

    function fixChallanBorders() {
        var table = document.querySelector('.waffle');
        if (!table) return;
        var tbody = table.querySelector('tbody');
        if (!tbody) return;
        var rows = tbody.querySelectorAll('tr');
        var maxCol = 18;

        var copyStarts = {};
        for(var i=0; i<rows.length; i++) {
             var firstCell = rows[i].querySelector('td');
             if (firstCell && firstCell.innerText.trim() === 'DELIVERY CHALLAN') {
                 copyStarts[i] = 1;
             }
        }

        var activeRowspans = {};
        for (var r = 0; r < rows.length; r++) {
            if (copyStarts[r]) activeRowspans = {};

            var tds = rows[r].querySelectorAll('td');
            if (tds.length === 0) continue;
            
            // remove spacer borders
            var isSpacer = true;
            for(var tmp=0; tmp<tds.length; tmp++) {
                if(tds[tmp].innerText.trim() !== '') { isSpacer=false; break; }
            }
            
            if (isSpacer && tds.length < 5) {
                // it's a spacer row
                for (var s = 0; s < tds.length; s++) {
                    tds[s].style.borderLeft = 'none';
                    tds[s].style.borderRight = 'none';
                }
                continue;
            }

            var tdIdx = 0;
            for (var c = 0; c < maxCol && tdIdx < tds.length; c++) {
                if (activeRowspans[c] && activeRowspans[c] > 0) {
                    activeRowspans[c]--;
                    continue;
                }

                var td = tds[tdIdx];
                var colspan = parseInt(td.getAttribute('colspan') || '1');
                var rowspan = parseInt(td.getAttribute('rowspan') || '1');

                if (c === 0 && td.innerText.trim() !== '') td.style.borderLeft = '2px solid #000';
                if (c + colspan >= maxCol && td.innerText.trim() !== '') td.style.borderRight = '2px solid #000';

                if (rowspan > 1) {
                    for (var cs = 0; cs < colspan; cs++) activeRowspans[c + cs] = rowspan - 1;
                }

                c += colspan - 1;
                tdIdx++;
            }
        }
    }
    fixChallanBorders();
</script>
`;

filesToFormat.forEach(f => {
    if (!fs.existsSync(f.path)) {
        console.log('Skipping missing file: ' + f.path);
        return;
    }
    console.log('Formatting: ' + f.path);
    let html = fs.readFileSync(f.path, 'utf8');

    // Remove existing scripts/print css if any to avoid duplicates
    html = html.replace(/<style>[\s\S]*?@media print[\s\S]*?<\/style>/gi, '');
    html = html.replace(/<!-- Print Button -->[\s\S]*?<\/script>/gi, '');

    // Add print CSS in <head> or at top
    html = html.replace('</style>', '</style>\\n' + printCss);

    // Add print buttons and script before </body>
    const script = f.type === 'bill' ? billScript : challanScript;
    if (html.includes('</body>')) {
        html = html.replace('</body>', script + '\\n</body>');
    } else {
        html += '\\n' + script;
    }

    fs.writeFileSync(f.path, html, 'utf8');
});

console.log('Formatting complete.');
