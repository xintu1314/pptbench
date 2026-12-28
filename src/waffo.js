export const DEFAULT_WAFFO_STORE_ID = '';
export const DEFAULT_WAFFO_STORE_UUID = '';
export const WebhookEventType = { OrderCompleted: 'order.completed', RefundSucceeded: 'refund.succeeded' };
export const TaxCategory = { Software: 'software' };
export function waffoEnv() { return { ok: false, sdkReady: false, webhookReady: false, mode: 'prod' }; }
export async function createWaffoCheckout() { throw new Error('Hosted checkout is served at https://pptbench.dev/studio/#pro'); }
export function verifyWaffoWebhookEvent() { throw new Error('Waffo webhook is handled by https://pptbench.dev'); }
