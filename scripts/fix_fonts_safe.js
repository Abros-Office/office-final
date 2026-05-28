const fs = require('fs');
const path = require('path');

function fixFonts(dir) {
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir);
    
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            fixFonts(fullPath);
        } else if (fullPath.endsWith('.html')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            let originalContent = content;

            // Safely replace docs-Calibri and Arial to include a generic sans-serif fallback
            // This prevents Android/iOS from using a serif default font when Arial isn't found
            content = content.replace(/font-family:\s*docs-Calibri,\s*Arial\s*;/gi, 'font-family: Arial, sans-serif;');
            content = content.replace(/font-family:\s*Arial\s*;/gi, 'font-family: Arial, sans-serif;');
            
            // Just in case there are inline styles with single quotes
            content = content.replace(/font-family:\s*'docs-Calibri',\s*Arial\s*;/gi, "font-family: Arial, sans-serif;");

            if (content !== originalContent) {
                console.log('Fixed fonts in ' + fullPath);
                fs.writeFileSync(fullPath, content, 'utf8');
            }
        }
    }
}

fixFonts('bill-challan');
fixFonts('meter-entry');
