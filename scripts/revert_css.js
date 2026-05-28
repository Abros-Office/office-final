const fs = require('fs');
const path = require('path');

function revertHtml(dir) {
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir);
    
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            revertHtml(fullPath);
        } else if (fullPath.endsWith('.html')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            let modified = false;

            // Remove viewport tag
            if (content.includes('name="viewport"')) {
                content = content.replace(/<meta name="viewport" content="width=device-width, initial-scale=1.0">\n?/g, '');
                modified = true;
            }

            // Revert the font-family change
            const brokenFontStack = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
            if (content.includes(brokenFontStack)) {
                // Since I replaced any font-family with Arial or docs-Calibri with this exact string, 
                // changing it back to docs-Calibri, Arial will restore the Google Sheets standard font stack.
                // It might make the print button font also docs-Calibri, but that's fine.
                content = content.replace(/font-family:\s*system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;/g, 'font-family: docs-Calibri, Arial;');
                modified = true;
            }

            if (modified) {
                console.log('Reverted ' + fullPath);
                fs.writeFileSync(fullPath, content, 'utf8');
            }
        }
    }
}

revertHtml('bill-challan');
revertHtml('meter-entry');
