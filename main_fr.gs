/**
 * ==========================================================================
 * Landing Page Speed Tester - Google Ads Script
 * ==========================================================================
 * Tests landing page performance via PageSpeed Insights API. Flags slow
 * pages and sends an email report. Optionally exports to Google Sheets.
 *
 * Requires a Google PageSpeed Insights API key (free).
 * https://developers.google.com/speed/docs/insights/v5/get-started
 *
 * Author:  Thibault Fayol - Consultant SEA
 * Website: https://thibaultfayol.com
 * License: MIT - Thibault Fayol Consulting
 * ==========================================================================
 */

var CONFIG = {
  TEST_MODE: true,
  EMAIL: 'contact@domain.com',
  PSI_API_KEY: '',
  STRATEGY: 'mobile',
  MIN_SCORE: 50,
  MAX_URLS_PER_RUN: 20,
  SPREADSHEET_URL: '',
  SHEET_NAME: 'Page Speed Results',
  CAMPAIGN_NAME_CONTAINS: ''
};

function main() {
  try {
    var tz = AdsApp.currentAccount().getTimeZone();
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var accountName = AdsApp.currentAccount().getName();

    Logger.log('=== Landing Page Speed Tester ===');
    Logger.log('Account: ' + accountName);
    Logger.log('Date: ' + today);

    if (!CONFIG.PSI_API_KEY) {
      Logger.log('ERROR: PSI_API_KEY is required.');
      return;
    }

    var urls = collectLandingPageUrls_();
    Logger.log('Unique landing page URLs found: ' + urls.length);

    if (urls.length === 0) {
      Logger.log('No landing page URLs found. Done.');
      return;
    }

    var urlsToTest = urls.slice(0, CONFIG.MAX_URLS_PER_RUN);
    Logger.log('Testing ' + urlsToTest.length + ' URL(s) this run.');

    var results = [];
    var slowPages = [];

    for (var i = 0; i < urlsToTest.length; i++) {
      var url = urlsToTest[i];
      var result = testPageSpeed_(url);
      results.push(result);

      var status = result.score >= CONFIG.MIN_SCORE ? 'OK' : 'SLOW';
      Logger.log('[' + (i + 1) + '/' + urlsToTest.length + '] ' +
        status + ' Score: ' + result.score + ' ' + url);

      if (result.score < CONFIG.MIN_SCORE) {
        slowPages.push(result);
      }
    }

    Logger.log('Slow pages (below ' + CONFIG.MIN_SCORE + '): ' + slowPages.length);

    if (!CONFIG.TEST_MODE && CONFIG.SPREADSHEET_URL) {
      exportToSheet_(results, today);
    }

    if (!CONFIG.TEST_MODE && slowPages.length > 0) {
      sendReport_(accountName, today, results, slowPages);
    } else if (slowPages.length === 0) {
      Logger.log('All landing pages meet the minimum score.');
    } else {
      Logger.log('[TEST MODE] Email not sent.');
    }

    Logger.log('=== Done ===');

  } catch (e) {
    Logger.log('FATAL ERROR: ' + e.message);
    if (!CONFIG.TEST_MODE) {
      MailApp.sendEmail(
        CONFIG.EMAIL,
        'ERROR - Page Speed Tester - ' + AdsApp.currentAccount().getName(),
        'Script failed:\n' + e.message + '\n\n' + e.stack
      );
    }
  }
}

function collectLandingPageUrls_() {
  var urlSet = {};

  var selector = AdsApp.ads()
    .withCondition("Status = 'ENABLED'")
    .withCondition("CampaignStatus = 'ENABLED'")
    .withCondition("AdGroupStatus = 'ENABLED'");

  if (CONFIG.CAMPAIGN_NAME_CONTAINS) {
    selector = selector.withCondition(
      "CampaignName CONTAINS_IGNORE_CASE '" + CONFIG.CAMPAIGN_NAME_CONTAINS + "'");
  }

  var adIterator = selector.get();
  while (adIterator.hasNext()) {
    var ad = adIterator.next();
    var finalUrls = ad.urls().getFinalUrls() || [];
    if (finalUrls.length > 0) {
      var url = finalUrls[0].split('?')[0].replace(/\/$/, '');
      urlSet[url] = true;
    }
  }

  return Object.keys(urlSet);
}

function testPageSpeed_(url) {
  var result = {
    url: url, score: 0, fcp: '', lcp: '', cls: '',
    tbt: '', speedIndex: '', error: ''
  };

  try {
    var apiUrl = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed' +
      '?url=' + encodeURIComponent(url) +
      '&strategy=' + CONFIG.STRATEGY +
      '&key=' + CONFIG.PSI_API_KEY;

    var response = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true });
    var code = response.getResponseCode();

    if (code !== 200) {
      result.error = 'HTTP ' + code;
      return result;
    }

    var data = JSON.parse(response.getContentText());
    var lh = data.lighthouseResult;

    if (!lh || !lh.categories || !lh.categories.performance) {
      result.error = 'No Lighthouse data returned';
      return result;
    }

    result.score = Math.round(lh.categories.performance.score * 100);

    var a = lh.audits || {};
    if (a['first-contentful-paint']) result.fcp = a['first-contentful-paint'].displayValue || '';
    if (a['largest-contentful-paint']) result.lcp = a['largest-contentful-paint'].displayValue || '';
    if (a['cumulative-layout-shift']) result.cls = a['cumulative-layout-shift'].displayValue || '';
    if (a['total-blocking-time']) result.tbt = a['total-blocking-time'].displayValue || '';
    if (a['speed-index']) result.speedIndex = a['speed-index'].displayValue || '';

  } catch (e) {
    result.error = e.message;
  }

  return result;
}

function exportToSheet_(results, today) {
  var ss = SpreadsheetApp.openByUrl(CONFIG.SPREADSHEET_URL);
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
    sheet.getRange(1, 1, 1, 9).setValues([[
      'Date', 'URL', 'Score', 'FCP', 'LCP', 'CLS', 'TBT', 'Speed Index', 'Error'
    ]]);
    sheet.getRange(1, 1, 1, 9).setFontWeight('bold');
  }

  var rows = results.map(function(r) {
    return [today, r.url, r.score, r.fcp, r.lcp, r.cls, r.tbt, r.speedIndex, r.error];
  });

  var lastRow = sheet.getLastRow();
  sheet.getRange(lastRow + 1, 1, rows.length, 9).setValues(rows);
  Logger.log('Exported ' + rows.length + ' result(s) to Sheet.');
}

function sendReport_(accountName, date, allResults, slowPages) {
  var slowRows = slowPages.map(function(r) {
    return '<tr style="background:#fff0f0">' +
      '<td style="font-size:11px;max-width:300px;word-break:break-all">' + r.url + '</td>' +
      '<td style="color:red;font-weight:bold">' + r.score + '</td>' +
      '<td>' + r.fcp + '</td><td>' + r.lcp + '</td><td>' + r.cls + '</td>' +
      '<td>' + r.tbt + '</td><td>' + (r.error || '-') + '</td></tr>';
  }).join('\n');

  var html =
    '<h2>Landing Page Speed Report</h2>' +
    '<p><b>Account:</b> ' + accountName + '<br><b>Date:</b> ' + date +
    '<br><b>Strategy:</b> ' + CONFIG.STRATEGY +
    '<br><b>Pages tested:</b> ' + allResults.length +
    '<br><b>Below threshold (' + CONFIG.MIN_SCORE + '):</b> <span style="color:red">' +
      slowPages.length + '</span></p>' +
    '<h3>Slow pages</h3>' +
    '<table border="1" cellpadding="4" cellspacing="0" style="border-collapse:collapse;font-size:12px">' +
    '<tr style="background:#f2f2f2"><th>URL</th><th>Score</th><th>FCP</th><th>LCP</th>' +
    '<th>CLS</th><th>TBT</th><th>Error</th></tr>' +
    slowRows + '</table>' +
    '<p style="color:#888;font-size:11px">Optimize slow pages to improve Quality Score.</p>';

  MailApp.sendEmail({
    to: CONFIG.EMAIL,
    subject: 'Page Speed Alert - ' + slowPages.length + ' slow page(s) - ' + accountName,
    htmlBody: html
  });
}
