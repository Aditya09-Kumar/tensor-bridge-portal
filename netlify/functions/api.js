const serverless = require('serverless-http');
const { createApp } = require('../../server');
const { isRemoteStoreConfigured, hydrateStoreFromRemote, flushStoreToRemote } = require('../../src/store');

let cachedHandler = null;

function getHandler() {
  if (!cachedHandler) {
    const app = createApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

exports.handler = async (event, context) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  if (isRemoteStoreConfigured()) {
    await hydrateStoreFromRemote();
  }

  const handler = getHandler();
  const response = await handler(event, context);

  if (isRemoteStoreConfigured()) {
    await flushStoreToRemote();
  }

  return response;
};
