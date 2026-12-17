/**
 * Telegram-бот: принимает email и записывает его на лист «Задача 2»
 * той Google Таблицы, к которой привязан этот скрипт.
 *
 * Настройка (Project Settings → Script properties):
 *   BOT_TOKEN   — токен бота от @BotFather
 *   WEBAPP_URL  — адрес веб-приложения после Deploy (нужен для setWebhook)
 */
const SHEET_NAME = 'Задача 2';
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function doPost(e) {
  try {
    const update = JSON.parse(e.postData.contents);
    if (isDuplicate_(update.update_id)) return ok_();

    const msg = update.message || update.edited_message;
    if (!msg || !msg.text) return ok_();

    const chatId = msg.chat.id;
    const text = msg.text.trim();

    if (text.startsWith('/start')) {
      send_(chatId, 'Привет! Пришли мне email, и я запишу его в таблицу.');
      return ok_();
    }

    const emails = text.match(EMAIL_RE);
    if (!emails) {
      send_(chatId, 'Не вижу email в сообщении. Пример: name@example.com');
      return ok_();
    }

    const sheet = getSheet_();
    const from = msg.from && msg.from.username ? '@' + msg.from.username : String(msg.from ? msg.from.id : '');
    emails.forEach(function (email) {
      sheet.appendRow([new Date(), email.toLowerCase(), from]);
    });
    send_(chatId, 'Записал в таблицу: ' + emails.join(', '));
  } catch (err) {
    console.error(err);
  }
  return ok_();
}

/** Запустить один раз после Deploy, чтобы Telegram слал сообщения в скрипт. */
function setWebhook() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('WEBAPP_URL');
  const res = UrlFetchApp.fetch(api_('setWebhook') + '?drop_pending_updates=true&url=' + encodeURIComponent(url));
  console.log(res.getContentText());
}

/** Проверить, куда сейчас смотрит вебхук и нет ли ошибок. */
function webhookInfo() {
  console.log(UrlFetchApp.fetch(api_('getWebhookInfo')).getContentText());
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) sheet.appendRow(['Дата', 'Email', 'Кто отправил']);
  return sheet;
}

// Telegram может прислать одно и то же сообщение повторно. Запоминаем
// update_id на 6 часов, чтобы не писать дубли. Сравнение «больше последнего»
// не годится: у разных ботов свои счётчики update_id.
function isDuplicate_(id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cache = CacheService.getScriptCache();
    const key = 'upd_' + id;
    if (cache.get(key)) return true;
    cache.put(key, '1', 21600);
    return false;
  } finally {
    lock.releaseLock();
  }
}

function send_(chatId, text) {
  UrlFetchApp.fetch(api_('sendMessage'), {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ chat_id: chatId, text: text }),
    muteHttpExceptions: true,
  });
}

function api_(method) {
  const token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  return 'https://api.telegram.org/bot' + token + '/' + method;
}

// Ничего не возвращаем: на ответ с содержимым Apps Script отдаёт редирект 302,
// Telegram считает его ошибкой и шлёт то же сообщение снова, задерживая очередь.
// Без содержимого Apps Script отвечает 200, и Telegram считает сообщение доставленным.
function ok_() {
  return;
}
