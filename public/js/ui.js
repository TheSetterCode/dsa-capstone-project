export function el(tag, props = {}, children = []) {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (name === 'className') element.className = value;
    else if (name.startsWith('on') && typeof value === 'function') {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (name in element && typeof value === 'boolean') element[name] = value;
    else element.setAttribute(name, String(value));
  }

  const add = (child) => {
    if (Array.isArray(child)) {
      child.forEach(add);
    } else if (child instanceof Node) {
      element.append(child);
    } else if (child !== undefined && child !== null && child !== false) {
      const text = document.createTextNode('');
      text.textContent = String(child);
      element.append(text);
    }
  };
  add(children);
  return element;
}

export function formatPrice(priceCents) {
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) throw new TypeError('Price must be whole cents');
  return new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: 'NGN', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(priceCents / 100);
}

export function formatEventDate(dateValue, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = new Date(dateValue);
  if (!Number.isFinite(date.getTime())) return 'Date to be announced';
  return new Intl.DateTimeFormat('en-NG', options).format(date);
}
