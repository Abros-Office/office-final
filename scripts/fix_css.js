const fs = require('fs');
const path = require('path');

function fixHtml(dir) {
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir);
    
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            fixHtml(fullPath);
        } else if (fullPath.endsWith('.html')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            let modified = false;

            // Remove broken stylesheet link
            if (content.includes('resources/sheet.css')) {
                content = content.replace(/<link[^>]*?href=["']resources\/sheet\.css["'][^>]*?>/g, '');
                modified = true;
            }

            // Add viewport meta tag if missing to make it readable on mobile
            if (!content.includes('name="viewport"')) {
                const viewportTag = '<meta name="viewport" content="width=device-width, initial-scale=1.0">';
                if (content.includes('<head>')) {
                    content = content.replace('<head>', '<head>\n    ' + viewportTag);
                } else if (content.includes('</style>')) {
                    // if no head tag, just put it after the first meta tag or before style
                    content = content.replace(/<style type="text\/css">/g, viewportTag + '\n<style type="text/css">');
                } else {
                    content = viewportTag + '\n' + content;
                }
                modified = true;
            }

            // Also replace Arial and docs-Calibri with system UI fonts so mobile devices use their default sans-serif font
            if (content.includes('Arial') || content.includes('docs-Calibri')) {
                 content = content.replace(/font-family:\s*[^;]*Arial[^;]*;/gi, 'font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;');
                 modified = true;
            }

            // Set a base font size for the waffle table if there isn't one (optional, helps with mobile)
            
            if (modified) {
                console.log('Fixed CSS and viewport in ' + fullPath);
                fs.writeFileSync(fullPath, content, 'utf8');
            }
        }
    }
}

fixHtml('bill-challan');
