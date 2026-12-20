import { Capacitor } from '@capacitor/core';
import { BrokerDirectory } from '../../../electron/broker-directory';
import { nativeFetch } from '../native-fetch';

// Inside the Android app pages are fetched by the native HTTP stack, so a broker's terminal page
// and the server catalogue are not subject to the WebView's cross-origin rules. In a plain phone
// browser the page's own fetch is used, and a host that refuses cross-origin reads reports it.
const fetchPage: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return Capacitor.isNativePlatform() ? nativeFetch(url, init) : fetch(input, init);
};

export const brokerDirectory = new BrokerDirectory('/tradexium/mobile/brokers', fetchPage);
