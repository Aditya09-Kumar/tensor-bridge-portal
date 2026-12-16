const serverless = require('serverless-http');
const { createApp } = require('../../server');
const { SESSION_COOKIE, parseCookies } = require('../../src/auth');
const { isRemoteStoreConfigured, hydrateStoreFromRemote, flushStoreToRemote } = require('../../src/store');

let cachedHandler = null;

function getHandler() {
  if (!cachedHandler) {
    const app = createApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

function getHydrationOptions(event) {
  const rawPath = (event && (event.rawUrl || event.path)) || '';
  const pathOnly = rawPath.split('?')[0];
  const cookieHeader = (event && event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const cookies = parseCookies(cookieHeader);
  const sessionToken = cookies[SESSION_COOKIE] || '';

  if (/\/api\/course\/?$/.test(pathOnly) || /\/\.netlify\/functions\/api\/course\/?$/.test(pathOnly)) {
    return { scope: 'course' };
  }
  if (/\/(?:api|\.netlify\/functions\/api)\/auth\//.test(pathOnly)) {
    return { scope: 'auth', sessionToken };
  }
  const stuMatch = pathOnly.match(/\/(?:api|\.netlify\/functions\/api)\/students\/([^/]+)/);
  if (stuMatch && stuMatch[1]) {
    return {
      scope: 'student',
      studentId: decodeURIComponent(stuMatch[1]),
      sessionToken
    };
  }
  return { scope: 'full' };
}

exports.handler = async (event, context) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  if (isRemoteStoreConfigured()) {
    await hydrateStoreFromRemote(fetch, getHydrationOptions(event));
  }

  const handler = getHandler();
  const response = await handler(event, context);

  if (isRemoteStoreConfigured()) {
    await flushStoreToRemote();
  }

  return response;
};
