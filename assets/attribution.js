// Only attributes supported by Kango's storefront API, never the full query string.
export const campaignFields = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
  'src', 'sck', 'fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'tblci', 'tbclid', 'msclkid'
];
export function campaign(search) {
  const params = new URLSearchParams(search);
  const result = {};
  for (const field of campaignFields) {
    const value = params.get(field)?.trim();
    if (value && value.length <= 1024 && !/[\u0000-\u001f\u007f]/.test(value)) result[field] = value;
  }
  return result;
}
