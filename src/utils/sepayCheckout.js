export const canPayWithSepay = (instructions) =>
  Boolean(
    instructions?.sepay_enabled &&
    String(instructions?.status || '').toLowerCase() !== 'cancelled' &&
    Number(instructions?.remaining_amount) > 0
  );

export const submitSepayCheckoutForm = ({ checkoutUrl, fields }) => {
  if (!checkoutUrl || !fields || typeof fields !== 'object') {
    throw new Error('Dữ liệu thanh toán SePay không hợp lệ');
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = checkoutUrl;
  form.style.display = 'none';

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = String(value);
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
};
