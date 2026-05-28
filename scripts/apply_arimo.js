const fs = require('fs');
const path = require('path');

const arimoGoogleFont = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Arimo:ital,wght@0,400..700;1,400..700&display=swap" rel="stylesheet">
`;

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

            // Inject Google Fonts link in <head> if present, else at top
            if (!content.includes('fonts.googleapis.com')) {
                if (content.includes('<head>')) {
                    content = content.replace('<head>', '<head>\n' + arimoGoogleFont);
                } else if (content.includes('<style')) {
                     content = content.replace('<style', arimoGoogleFont + '\n<style');
                } else {
                    content = arimoGoogleFont + '\n' + content;
                }
            }

            // Replace all Arial/sans-serif definitions to use Arimo
            content = content.replace(/font-family:\s*Arial,\s*sans-serif\s*;/gi, "font-family: 'Arimo', Arial, sans-serif !important;");
            content = content.replace(/font-family:\s*docs-Calibri,\s*Arial\s*;/gi, "font-family: 'Arimo', Arial, sans-serif !important;");
            
            // Just in case
            content = content.replace(/font-family:\s*"Courier New"\s*;/gi, "font-family: 'Courier New', Courier, monospace;");

            if (content !== originalContent) {
                console.log('Fixed Arimo font in ' + fullPath);
                fs.writeFileSync(fullPath, content, 'utf8');
            }
        }
    }
}

fixFonts('bill-challan');
fixFonts('meter-entry');
fixFonts('generator');
console.log('Finished applying Arimo Web Font.');
