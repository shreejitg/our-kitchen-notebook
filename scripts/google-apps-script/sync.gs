/**
 * Our Kitchen Notebook — Google Apps Script Sunday Sync Trigger
 *
 * Why Markdown export instead of Docs API?
 *   Google Docs' REST API (`documents.get`) does NOT expose the checked/unchecked
 *   state of empty native checkboxes in table cells. Exporting the document as
 *   Markdown (`export?format=md`) preserves `[x]` vs `[ ]` accurately!
 *
 * Setup (one time, ~3 minutes):
 *   1. Open https://script.google.com and create a new project.
 *   2. Paste this file into `Code.gs`.
 *   3. Go to Project Settings -> Script Properties and add:
 *        - APP_URL       : https://your-app.vercel.app   (no trailing slash)
 *        - SYNC_API_KEY  : <same value as Vercel env var SYNC_API_KEY>
 *        - GOOGLE_DOC_ID : 1GjtnjY8yo2eSSBrSvIeMbs_Fg1-SmbI4Yzwr7MGKoEk
 *   4. Run `testSyncNow()` once to grant Drive/Docs/External Request permissions
 *      and verify the sync response in Execution Log.
 *   5. Run `setupSundayTrigger()` once to run automatically every Sunday at 7 PM.
 */

var DEFAULT_DOC_ID = '1GjtnjY8yo2eSSBrSvIeMbs_Fg1-SmbI4Yzwr7MGKoEk';

function syncRecipesFromDoc(force) {
  var props = PropertiesService.getScriptProperties();
  var appUrl = (props.getProperty('APP_URL') || '').replace(/\/+$/, '');
  var apiKey = props.getProperty('SYNC_API_KEY') || '';
  var docId = props.getProperty('GOOGLE_DOC_ID') || DEFAULT_DOC_ID;

  if (!appUrl || !apiKey) {
    throw new Error('Missing APP_URL or SYNC_API_KEY in Script Properties.');
  }

  // Touch DriveApp so Apps Script automatically requests the Google Drive OAuth
  // scope for ScriptApp.getOAuthToken() (without this, the token lacks Drive scope
  // and export returns HTTP 401).
  var docName = DriveApp.getFileById(docId).getName();

  // Export via the Google Drive v3 API as Markdown so native `Tried?` checkboxes
  // serialize as [x] / [ ].
  var exportUrl =
    'https://www.googleapis.com/drive/v3/files/' +
    encodeURIComponent(docId) +
    '/export?mimeType=text%2Fmarkdown';

  var docResponse = UrlFetchApp.fetch(exportUrl, {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    },
    muteHttpExceptions: true,
  });

  if (docResponse.getResponseCode() !== 200) {
    throw new Error(
      'Failed to export Google Doc "' +
        docName +
        '" (HTTP ' +
        docResponse.getResponseCode() +
        '): ' +
        docResponse.getContentText()
    );
  }

  var markdown = docResponse.getContentText('UTF-8');
  Logger.log('Exported "%s" (%s chars).', docName, markdown.length);

  var syncResponse = UrlFetchApp.fetch(appUrl + '/api/recipes/sync', {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: {
      Authorization: 'Bearer ' + apiKey,
    },
    payload: JSON.stringify({
      markdown: markdown,
      source: 'google-apps-script',
      force: Boolean(force),
    }),
    muteHttpExceptions: true,
  });

  var status = syncResponse.getResponseCode();
  var body = syncResponse.getContentText();
  Logger.log('Sync HTTP %s: %s', status, body);

  if (status < 200 || status >= 300) {
    throw new Error('Sync API returned HTTP ' + status + ': ' + body);
  }
}

function testSyncNow() {
  syncRecipesFromDoc(false);
}

function forceResyncNow() {
  syncRecipesFromDoc(true);
}

function setupSundayTrigger() {
  // Remove existing triggers for syncRecipesFromDoc to avoid duplicates
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'syncRecipesFromDoc') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  // Schedule weekly every Sunday evening (~7:00 PM in script's timezone)
  ScriptApp.newTrigger('syncRecipesFromDoc')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(19)
    .create();

  Logger.log('Scheduled Sunday 7:00 PM trigger for syncRecipesFromDoc.');
}
