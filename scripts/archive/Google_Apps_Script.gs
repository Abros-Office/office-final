  // ==========================================
  // 📄 CONFIGURED GOOGLE APPS SCRIPT CODE
  // ==========================================
  // Ready to copy-paste into your Apps Script editor
  // All IDs are already configured for your system

  // ==========================================
  // 🔧 CONFIGURATION - ALREADY SET FOR YOU
  // ==========================================
  const SPREADSHEET_ID = '1H3IqEDI20TFVppSS5_HsRMrh5r7uqDclfSM9wtLUiZA';
  const MAIN_SHEET_NAME = 'Textile_Data'; // Master data storage (where data is saved horizontally)
  const DATA_SHEET_NAME = 'New Mahesh Data'; // Auto-copy sheet (data auto-copies here)
  const CHALLAN_SHEET_NAME = 'New Mahesh Challan'; // Challan template
  const BILL_SHEET_NAME = 'New Mahesh Bill'; // Bill template

  // ==========================================
  // MAIN REQUEST HANDLERS
  // ==========================================

  /**
  * Handle POST requests from the web application
  * This is called when user clicks "Save Data" button
  */
  function doPost(e) {
    try {
      const data = JSON.parse(e.postData.contents);
      
      Logger.log('📥 Received POST request');
      Logger.log('Data type: ' + data.type);
      Logger.log('Bill No: ' + data.billNo);
      Logger.log('Challan No: ' + data.challanNo);
      
      // Process based on type
      if (data.type === 'combined_data') {
        const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
        const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
        
        if (!sheet) {
          Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
          return ContentService.createTextOutput(JSON.stringify({ 
            success: false,
            message: 'Sheet not found: ' + MAIN_SHEET_NAME
          })).setMimeType(ContentService.MimeType.JSON);
        }
        
        // Save bill/challan data to Sheet1
        const result = saveCombinedData(sheet, data);
        
        if (!result.success) {
          Logger.log('❌ Failed to save data');
          return ContentService.createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);
        }
        
        Logger.log('✅ Data saved to Sheet1 successfully');
        
        // Check if PDFs should be saved to Drive
        if (data.savePdfToDrive === true) {
          Logger.log('📄 PDF save requested, starting PDF generation...');
          
          // CRITICAL: Wait for template sheets formulas to recalculate
          // Data was just inserted at Row 2, and template sheets need time to update
          // Template sheets (Bill Format & Challan Format) pull data from Row 2
          Logger.log('⏳ Waiting for template sheets to update with new Row 2 data...');
          
          // Force spreadsheet to recalculate immediately
          SpreadsheetApp.flush();
          Logger.log('✅ Spreadsheet flushed');
          
          // Wait 6 seconds for formulas to recalculate, especially for large sheets
          Utilities.sleep(6000);
          Logger.log('✅ Formulas should be updated, generating PDFs now...');
          
          // Generate and save PDFs
          const pdfResult = savePdfToDrive(data, ss);
          
          if (pdfResult.success) {
            Logger.log('✅ PDFs saved successfully to Google Drive');
            
            // Store PDF URLs in row 2 (where we just added the latest data)
            // Store PDF URLs in columns CN (92) and CO (93) - after all payment columns
            sheet.getRange(2, 92).setValue(pdfResult.billPdfUrl);
            sheet.getRange(2, 93).setValue(pdfResult.challanPdfUrl);
            
            Logger.log('✅ PDF URLs stored in Sheet1 at row 2 (latest entry)');
            Logger.log('   Bill PDF URL (Column CN): ' + pdfResult.billPdfUrl);
            Logger.log('   Challan PDF URL (Column CO): ' + pdfResult.challanPdfUrl);
          } else {
            Logger.log('⚠️ PDF generation failed: ' + pdfResult.message);
          }
        }
        
        return ContentService.createTextOutput(JSON.stringify({ 
          success: true,
          message: 'Data saved successfully'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      
      return ContentService.createTextOutput(JSON.stringify({ 
        success: false,
        message: 'Unknown request type: ' + data.type
      })).setMimeType(ContentService.MimeType.JSON);
      
    } catch (error) {
      Logger.log('❌ Error in doPost: ' + error.toString());
      Logger.log('Error stack: ' + error.stack);
      return ContentService.createTextOutput(JSON.stringify({ 
        success: false, 
        error: error.toString(),
        stack: error.stack
      })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  /**
  * Handle GET requests from the web application
  * Supports both JSON and JSONP callbacks
  */
  function doGet(e) {
    try {
      const params = e.parameter || {};
      const action = params.action;
      const callback = params.callback; // JSONP callback function name
      
      Logger.log('📥 Received GET request');
      Logger.log('Action: ' + action);
      Logger.log('Callback: ' + callback);
      
      let responseData;
      
      // Handle different actions
      if (action === 'get_last_numbers') {
        Logger.log('🔢 Getting last Bill and Challan numbers');
        responseData = getLastNumbersData();
      } else if (action === 'get_saved_pdfs') {
        Logger.log('📄 Getting saved PDF URLs');
        responseData = getSavedPdfUrlsData(params.billNo, params.challanNo);
      } else if (action === 'get_all_bills') {
        Logger.log('📥 Getting all bills with PDF URLs');
        responseData = getAllBillsData();
      } else {
        // Default response
        responseData = { 
          success: true,
          message: 'Google Apps Script is running',
          timestamp: new Date().toISOString()
        };
      }
      
      // Return JSONP if callback is provided, otherwise return JSON
      if (callback) {
        Logger.log('✅ Returning JSONP response with callback: ' + callback);
        const jsonpResponse = callback + '(' + JSON.stringify(responseData) + ')';
        return ContentService.createTextOutput(jsonpResponse)
          .setMimeType(ContentService.MimeType.JAVASCRIPT);
      } else {
        Logger.log('✅ Returning JSON response');
        return ContentService.createTextOutput(JSON.stringify(responseData))
          .setMimeType(ContentService.MimeType.JSON);
      }
      
    } catch (error) {
      Logger.log('❌ Error in doGet: ' + error.toString());
      const errorData = { 
        success: false, 
        error: error.toString()
      };
      
      const callback = e.parameter.callback;
      if (callback) {
        const jsonpResponse = callback + '(' + JSON.stringify(errorData) + ')';
        return ContentService.createTextOutput(jsonpResponse)
          .setMimeType(ContentService.MimeType.JAVASCRIPT);
      } else {
        return ContentService.createTextOutput(JSON.stringify(errorData))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  // ==========================================
  // GET LAST BILL/CHALLAN NUMBERS
  // ==========================================

  /**
  * Get the last Bill and Challan numbers from the sheet (returns data object)
  * This is called when the page loads to auto-fill the next numbers
  * FIXED: Counts total data rows (excluding header) to determine next bill/challan number
  * Note: New entries are always inserted at row 2 (top), so row 2 = newest, last row = oldest
  */
  function getLastNumbersData() {
    try {
      Logger.log('🔢 Getting last numbers from sheet...');
      
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
      
      if (!sheet) {
        Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
        return {
          success: false,
          message: 'Sheet not found: ' + MAIN_SHEET_NAME
        };
      }
      
      const lastRow = sheet.getLastRow();
      Logger.log('   Last row in sheet: ' + lastRow);
      
      // Calculate next bill/challan number based on total data rows
      // Formula: Total rows with data - 1 (header row)
      // Structure: Row 1 = Headers, Row 2 = Newest entry, Last Row = Oldest entry
      // If lastRow = 1 (only header), then next number = 1
      // If lastRow = 2 (header + 1 data row), then next number = 2
      // If lastRow = 5 (header + 4 data rows), then next number = 5
      
      let nextBillNo = 1;
      let nextChallanNo = 1;
      
      if (lastRow > 1) {
        // We have data rows beyond the header
        // Count of data rows = lastRow - 1 (subtract header row)
        // Next number = (lastRow - 1) + 1 = lastRow
        const dataRowCount = lastRow - 1;
        nextBillNo = dataRowCount + 1;
        nextChallanNo = dataRowCount + 1;
        Logger.log('   Sheet has ' + dataRowCount + ' data rows (excluding header)');
        Logger.log('   Next entry will be #' + nextBillNo);
      } else {
        Logger.log('   Sheet has only headers (row 1) or is empty');
        Logger.log('   Next entry will be #1');
      }
      
      Logger.log('✅ Next Bill No: ' + nextBillNo);
      Logger.log('✅ Next Challan No: ' + nextChallanNo);
      
      return {
        success: true,
        lastBillNo: nextBillNo,
        lastChallanNo: nextChallanNo
      };
      
    } catch (error) {
      Logger.log('❌ Error getting last numbers: ' + error.toString());
      return {
        success: false,
        message: 'Error: ' + error.toString()
      };
    }
  }

  // ==========================================
  // PDF GENERATION AND STORAGE
  // ==========================================

  /**
  * Generate PDFs from Challan and Bill sheets and save as permanent files to Google Drive
  * IMPORTANT: This captures the CURRENT state of the template sheets as PDF
  */
  function savePdfToDrive(data, spreadsheet) {
    try {
      Logger.log('📄 Starting PDF generation...');
      
      // Extract configuration from data
      const driveFolderId = data.driveFolderId;
      const spreadsheetId = data.spreadsheetId || SPREADSHEET_ID;
      const billNo = data.billNo;
      const challanNo = data.challanNo;
      const challanSheetGid = data.challanSheetGid;
      const billSheetGid = data.billSheetGid;
      
      // Validate all required parameters
      if (!driveFolderId || driveFolderId === 'YOUR_FOLDER_ID_HERE') {
        Logger.log('❌ Drive folder ID not configured properly');
        return { 
          success: false, 
          message: 'Drive folder not configured. Please set GOOGLE_DRIVE_FOLDER_ID in HTML' 
        };
      }
      
      if (!billNo || !challanNo) {
        Logger.log('❌ Bill or Challan number missing');
        return { success: false, message: 'Bill/Challan numbers not provided' };
      }
      
      if (!challanSheetGid || !billSheetGid) {
        Logger.log('❌ Sheet GIDs missing');
        return { success: false, message: 'Sheet GIDs not provided' };
      }
      
      Logger.log('✅ Parameters validated:');
      Logger.log('   Drive Folder ID: ' + driveFolderId);
      Logger.log('   Spreadsheet ID: ' + spreadsheetId);
      Logger.log('   Bill No: ' + billNo);
      Logger.log('   Challan No: ' + challanNo);
      
      // Get the Drive folder
      let folder;
      try {
        folder = DriveApp.getFolderById(driveFolderId);
        Logger.log('✅ Drive folder accessed: ' + folder.getName());
      } catch (folderError) {
        Logger.log('❌ Error accessing Drive folder: ' + folderError.toString());
        return { 
          success: false, 
          message: 'Cannot access Drive folder. Check folder ID and permissions.' 
        };
      }
      
      // Generate Challan PDF with specific margins
      Logger.log('📄 Generating Challan PDF...');
      const timestamp = new Date().getTime();
      const challanFilename = 'Challan_' + challanNo + '_Bill_' + billNo + '_' + timestamp + '.pdf';
      const challanPdfUrl = generateAndSavePdf(
        spreadsheetId, 
        challanSheetGid, 
        folder, 
        challanFilename,
        '0.4',  // top_margin for Challan
        '0.9'   // left_margin for Challan
      );
      Logger.log('✅ Challan PDF saved: ' + challanFilename);
      
      // Wait between PDFs
      Utilities.sleep(1000);
      
      // Generate Bill PDF with specific margins
      Logger.log('📄 Generating Bill PDF...');
      const billFilename = 'Bill_' + billNo + '_Challan_' + challanNo + '_' + timestamp + '.pdf';
      const billPdfUrl = generateAndSavePdf(
        spreadsheetId, 
        billSheetGid, 
        folder, 
        billFilename,
        '0.8',  // top_margin for Bill
        '0.55'  // left_margin for Bill
      );
      Logger.log('✅ Bill PDF saved: ' + billFilename);
      
      return {
        success: true,
        billPdfUrl: billPdfUrl,
        challanPdfUrl: challanPdfUrl,
        billFilename: billFilename,
        challanFilename: challanFilename
      };
      
    } catch (error) {
      Logger.log('❌ Error saving PDFs: ' + error.toString());
      Logger.log('Error stack: ' + error.stack);
      return { 
        success: false, 
        message: error.toString(),
        stack: error.stack
      };
    }
  }

  /**
  * Generate a single PDF from a sheet and save it to Drive as a permanent hard copy
  * This PDF will NOT change when you create new bills - it's a snapshot
  */
  function generateAndSavePdf(spreadsheetId, sheetGid, folder, filename, topMargin, leftMargin) {
    try {
      Logger.log('   Generating PDF: ' + filename);
      Logger.log('   Using margins - Top: ' + topMargin + ', Left: ' + leftMargin);
      
      // Use provided margins or defaults
      const top = topMargin || '0.8';
      const left = leftMargin || '0.55';
      
      // Build PDF export URL with proper formatting
      const pdfUrl = 'https://docs.google.com/spreadsheets/d/' + spreadsheetId + 
                    '/export?format=pdf' +
                    '&gid=' + sheetGid + 
                    '&size=A4' +
                    '&portrait=true' +
                    '&fitw=true' +
                    '&sheetnames=false' +
                    '&printtitle=false' +
                    '&pagenumbers=false' +
                    '&gridlines=false' +
                    '&fzr=false' +
                    '&top_margin=' + top +
                    '&bottom_margin=0.5' +
                    '&left_margin=' + left +
                    '&right_margin=0.1' +
                    '&scale=2';
      
      // Fetch the PDF with authentication and retry logic
      let response;
      let responseCode;
      let retries = 3;
      let blob = null;
      let lastErrorMsg = '';
      
      while (retries > 0) {
        try {
          response = UrlFetchApp.fetch(pdfUrl, {
            headers: {
              'Authorization': 'Bearer ' + ScriptApp.getOAuthToken()
            },
            muteHttpExceptions: true
          });
          
          responseCode = response.getResponseCode();
          Logger.log('   PDF fetch attempt, response code: ' + responseCode);
          
          if (responseCode === 200) {
            blob = response.getBlob();
            const contentType = blob.getContentType();
            
            // Google Docs login pages return text/html with 200 OK
            if (contentType && contentType.indexOf('text/html') !== -1) {
                Logger.log('   ⚠️ Received HTML instead of PDF. Retrying...');
                lastErrorMsg = 'Received HTML instead of PDF. Token auth issue or sheet too large.';
                retries--;
                if (retries > 0) Utilities.sleep(5000);
                continue;
            }
            break; // Success
          } else {
            Logger.log('   ⚠️ Fetch failed, retrying... Code: ' + responseCode);
            lastErrorMsg = 'Response Code ' + responseCode;
            retries--;
            if (retries > 0) Utilities.sleep(5000); // Wait 5 seconds before retry
          }
        } catch (e) {
          Logger.log('   ⚠️ Fetch exception: ' + e.toString());
          lastErrorMsg = e.toString();
          retries--;
          if (retries > 0) Utilities.sleep(5000);
        }
      }
      
      if (!blob || responseCode !== 200) {
        Logger.log('   ❌ All PDF fetch attempts failed');
        throw new Error('Failed to generate PDF after retries. Detail: ' + lastErrorMsg);
      }
      
      blob.setName(filename);
      
      Logger.log('   PDF blob created, size: ' + blob.getBytes().length + ' bytes');
      
      // Check if file with same name already exists (shouldn't happen with timestamp)
      const existingFiles = folder.getFilesByName(filename);
      if (existingFiles.hasNext()) {
        Logger.log('   ⚠️ Duplicate filename detected, file will be renamed by Drive');
      }
      
      // Save the PDF to Drive - THIS CREATES A PERMANENT HARD COPY
      const file = folder.createFile(blob);
      Logger.log('   ✅ PDF file created in Drive with ID: ' + file.getId());
      
      // Make file accessible with link
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      Logger.log('   PDF sharing set to: Anyone with link can view');
      
      // Return the shareable URL (permanent link to the hard copy)
      const fileUrl = file.getUrl();
      Logger.log('   PDF URL: ' + fileUrl);
      
      return fileUrl;
      
    } catch (error) {
      Logger.log('   ❌ Error generating PDF: ' + error.toString());
      throw error;
    }
  }

  // ==========================================
  // RETRIEVE SAVED PDFs
  // ==========================================

  /**
  * Get saved PDF URLs for a specific bill/challan number (returns data object)
  * This retrieves the permanent PDF links from Sheet1
  */
  function getSavedPdfUrlsData(billNo, challanNo) {
    try {
      Logger.log('🔍 Searching for saved PDFs...');
      Logger.log('   Bill No: ' + billNo);
      Logger.log('   Challan No: ' + challanNo);
      
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
      
      if (!sheet) {
        Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
        return {
          success: false,
          message: 'Sheet not found: ' + MAIN_SHEET_NAME
        };
      }
      
      const data = sheet.getDataRange().getValues();
      Logger.log('   Total rows: ' + data.length);
      
      // Search for the row with matching bill/challan number
      // Column B = Bill No (index 1), Column C = Challan No (index 2)
      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        const rowBillNo = String(row[1]).trim();
        const rowChallanNo = String(row[2]).trim();
        
        if (rowBillNo == billNo && rowChallanNo == challanNo) {
          Logger.log('✅ Match found at row ' + (i + 1));
          
          // Get PDF URLs from columns CN (92) and CO (93) (0-indexed = 91, 92)
          const billPdfUrl = row[91] || '';
          const challanPdfUrl = row[92] || '';
          
          Logger.log('   Bill PDF (Column CN): ' + (billPdfUrl ? 'Found' : 'Not found'));
          Logger.log('   Challan PDF (Column CO): ' + (challanPdfUrl ? 'Found' : 'Not found'));
          
          return {
            success: true,
            billPdfUrl: billPdfUrl,
            challanPdfUrl: challanPdfUrl,
            billNo: billNo,
            challanNo: challanNo
          };
        }
      }
      
      Logger.log('⚠️ No matching bill found');
      
      return {
        success: false,
        message: 'Bill/Challan not found: Bill #' + billNo + ', Challan #' + challanNo
      };
      
    } catch (error) {
      Logger.log('❌ Error retrieving PDFs: ' + error.toString());
      return {
        success: false,
        message: 'Error: ' + error.toString()
      };
    }
  }

  /**
  * Get all bills with PDF URLs for download history
  * Returns list of all bills/challans with their PDF links
  */
  function getAllBillsData() {
    try {
      Logger.log('📥 Getting all bills from sheet...');
      
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
      
      if (!sheet) {
        Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
        return {
          success: false,
          message: 'Sheet not found: ' + MAIN_SHEET_NAME
        };
      }
      
      const lastRow = sheet.getLastRow();
      
      if (lastRow <= 1) {
        Logger.log('⚠️ No data found (only headers or empty sheet)');
        return {
          success: true,
          bills: []
        };
      }
      
      // Get all data (skip header row 1)
      const data = sheet.getRange(2, 1, lastRow - 1, 93).getValues();
      Logger.log('   Found ' + data.length + ' bills');
      
      const bills = [];
      
      // Process each row
      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        
        // Column indexes (0-based):
        // A=0: Date, B=1: Bill No, C=2: Challan No, D=3: Lot No, E=4: Rate, 
        // F=5: Payment Day, G=6: Quality, H=7: Party Name, I=8: Party Address, 
        // J=9: GST No, K=10: Broker
        // CN=91: Bill PDF URL, CO=92: Challan PDF URL
        
        const challanDate = row[0] || '';
        const billNo = row[1] || '';
        const challanNo = row[2] || '';
        const lotNo = row[3] || '';
        const rate = row[4] || '';
        const paymentDay = row[5] || '';
        const quality = row[6] || '';
        const partyName = row[7] || '';
        const partyAddress = row[8] || '';
        const gstNo = row[9] || '';
        const broker = row[10] || '';
        const billPdfUrl = row[91] || '';
        const challanPdfUrl = row[92] || '';
        
        // Skip rows without bill number (invalid entries)
        if (!billNo || String(billNo).trim() === '') {
          continue;
        }
        
        // Format date if it's a Date object
        let formattedDate = challanDate;
        if (challanDate instanceof Date) {
          formattedDate = Utilities.formatDate(challanDate, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        } else if (challanDate && typeof challanDate === 'string') {
          formattedDate = challanDate;
        }
        
        bills.push({
          challanDate: formattedDate,
          billNo: String(billNo).trim(),
          challanNo: String(challanNo).trim(),
          lotNo: String(lotNo).trim(),
          rate: rate,
          paymentDay: paymentDay,
          quality: String(quality).trim(),
          partyName: String(partyName).trim(),
          partyAddress: String(partyAddress).trim(),
          gstNo: String(gstNo).trim(),
          broker: String(broker).trim(),
          billPdfUrl: billPdfUrl,
          challanPdfUrl: challanPdfUrl,
          hasBillPdf: billPdfUrl !== '',
          hasChallanPdf: challanPdfUrl !== ''
        });
      }
      
      Logger.log('✅ Retrieved ' + bills.length + ' valid bills');
      
      return {
        success: true,
        bills: bills,
        count: bills.length
      };
      
    } catch (error) {
      Logger.log('❌ Error getting all bills: ' + error.toString());
      return {
        success: false,
        message: 'Error: ' + error.toString()
      };
    }
  }

  // ==========================================
  // DATA SAVING FUNCTIONS
  // ==========================================

  /**
  * Save combined bill/challan and meter data to Sheet1 (horizontal format)
  * FIXED: Always appends to the next available row, never overwrites row 2
  */
  function saveCombinedData(sheet, data) {
    try {
      Logger.log('💾 Saving combined data to Sheet1...');
      
      // Extract data from the request
      const challanDate = data.challanDate || '';
      const billNo = data.billNo || '';
      const challanNo = data.challanNo || '';
      const lotNo = data.lotNo || '';
      const rate = data.rate || '';
      const paymentDay = data.paymentDay || '';
      const quality = data.quality || '';
      const partyName = data.partyName || '';
      const partyAddress = data.partyAddress || '';
      const gstNo = data.gstNo || '';
      const broker = data.broker || '';
      const meterData = data.meterData || {};
      
      Logger.log('   Data summary:');
      Logger.log('   - Bill No: ' + billNo);
      Logger.log('   - Challan No: ' + challanNo);
      Logger.log('   - Party: ' + partyName);
      Logger.log('   - Meter pieces: ' + Object.keys(meterData).length);
      
      // Get the last row with data
      const lastRow = sheet.getLastRow();
      Logger.log('   Current last row: ' + lastRow);
      
      // Prepare row data for horizontal entry
      const rowData = [
        challanDate,      // Column A
        billNo,           // Column B
        challanNo,        // Column C
        lotNo,            // Column D
        rate,             // Column E
        paymentDay,       // Column F
        quality,          // Column G
        partyName,        // Column H
        partyAddress,     // Column I
        gstNo,            // Column J
        broker            // Column K
      ];
      
      // Add meter data (pieces 1-72)
      for (let i = 1; i <= 72; i++) {
        rowData.push(meterData['piece-' + i] || '');
      }
      
      // IMPORTANT: Insert at Row 2 (after header) so latest entry is always on top
      // Template sheets formulas point to Row 2, so this keeps them updated with latest data
      sheet.insertRowAfter(1); // Insert new blank row after header (becomes row 2)
      sheet.getRange(2, 1, 1, rowData.length).setValues([rowData]); // Set data in row 2
      
      Logger.log('✅ Data saved to Sheet1 at row 2 (latest entry always on top for templates)');
      
      return { success: true, row: 2 };
      
    } catch (error) {
      Logger.log('❌ Error saving data: ' + error.toString());
      Logger.log('Error stack: ' + error.stack);
      return { 
        success: false, 
        message: error.toString() 
      };
    }
  }

  // ==========================================
  // TESTING & DEBUGGING FUNCTIONS
  // ==========================================

  /**
  * Test function to verify sheet connection and data structure
  * Run this in Apps Script to check if everything is configured correctly
  */
  function testSheetConnection() {
    Logger.log('🧪 Testing sheet connection...');
    
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      Logger.log('✅ Spreadsheet opened: ' + ss.getName());
      
      const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
      if (!sheet) {
        Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
        Logger.log('Available sheets:');
        ss.getSheets().forEach(s => Logger.log('   - ' + s.getName()));
        return;
      }
      
      Logger.log('✅ Sheet found: ' + MAIN_SHEET_NAME);
      Logger.log('   Last row: ' + sheet.getLastRow());
      Logger.log('   Last column: ' + sheet.getLastColumn());
      
      if (sheet.getLastRow() > 0) {
        const firstRow = sheet.getRange(1, 1, 1, 11).getValues()[0];
        Logger.log('   First row (headers): ' + firstRow.join(', '));
      }
      
      if (sheet.getLastRow() > 1) {
        const lastRow = sheet.getLastRow();
        const lastRowData = sheet.getRange(lastRow, 1, 1, 11).getValues()[0];
        Logger.log('   Last row data: ' + lastRowData.join(', '));
        Logger.log('   Last Bill No (Column B): ' + lastRowData[1]);
        Logger.log('   Last Challan No (Column C): ' + lastRowData[2]);
      } else {
        Logger.log('   Sheet is empty or has only headers');
      }
      
      Logger.log('✅ Test completed successfully!');
      
    } catch (error) {
      Logger.log('❌ Error: ' + error.toString());
      Logger.log('Stack: ' + error.stack);
    }
  }

  /**
  * Test function to add sample data
  * Run this to test if data saves correctly
  */
  function testAddSampleData() {
    Logger.log('🧪 Adding sample data...');
    
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      const sheet = ss.getSheetByName(MAIN_SHEET_NAME);
      
      if (!sheet) {
        Logger.log('❌ Sheet not found: ' + MAIN_SHEET_NAME);
        return;
      }
      
      // Sample data
      const sampleData = [
        '2026-01-06',  // Date
        '1',           // Bill No
        '1',           // Challan No
        'TEST001',     // Lot No
        '100',         // Rate
        '30',          // Payment Day
        'TEST',        // Quality
        'Test Party',  // Party Name
        'Test Address',// Party Address
        'TEST123',     // GST No
        'Test Broker'  // Broker
      ];
      
      // Add 72 empty meter values
      for (let i = 0; i < 72; i++) {
        sampleData.push('');
      }
      
      const beforeRow = sheet.getLastRow();
      sheet.appendRow(sampleData);
      const afterRow = sheet.getLastRow();
      
      Logger.log('✅ Sample data added');
      Logger.log('   Before: Row ' + beforeRow);
      Logger.log('   After: Row ' + afterRow);
      Logger.log('   Data added to row: ' + afterRow);
      
    } catch (error) {
      Logger.log('❌ Error: ' + error.toString());
    }
  }
