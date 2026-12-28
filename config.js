// Things the sales team edits. No other file needs to change.
const CONFIG = {
  // Fill in to switch on the call, WhatsApp and email buttons.
  // whatsapp: digits only with country code, for example '38344000000'
  contact: { phone: '', whatsapp: '', email: '' },

  // Apartment codes exactly as on the plans, for example ['A1-1', 'B5-21']
  sold: [],
  reserved: [],

  // Price in euro per apartment, for example { 'A1-1': 75000 }.
  // An apartment without a price shows "Price on request".
  prices: {}
};
