/* =========================================================================
   MD Solar CRM - business logic
   Single-file front-end app. All data persisted in localStorage.
   ========================================================================= */

const STORE_KEY = 'mdsolar_crm_v1';

// ---------------------------- Data layer ----------------------------------
const DB = {
  data: null,
  load() {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      try { this.data = JSON.parse(raw); }
      catch { this.data = null; }
    }
    if (!this.data) {
      this.data = { customers: [], products: [], sales: [], expenses: [], counters: { invoice: 1000, receipt: 5000 } };
      seedSample(this.data);
      this.save();
    }
    return this.data;
  },
  save() { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); },
  reset() { localStorage.removeItem(STORE_KEY); this.data = null; this.load(); }
};

const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = n => '$' + (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / 86400000);
const addDays = (date, n) => { const d = new Date(date); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (date, n) => { const d = new Date(date); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

// ---------------------------- Customer classification ----------------------
/*
  Segments computed from purchase history:
    Very Active : total spent >= $10,000  AND  last purchase within 60 days
    Active      : total spent >= $2,000   AND  last purchase within 90 days
    Temporary   : >=1 purchase, last purchase within 90 days, below Active threshold
    Weak        : no purchase OR last purchase older than 90 days OR very low spend
*/
function classifyCustomer(c) {
  const sales = DB.data.sales.filter(s => s.customerId === c.id);
  const totalSpent = sales.reduce((s, x) => s + x.total, 0);
  const orders = sales.length;
  const lastDate = sales.map(s => s.date).sort().pop() || null;
  const daysSince = lastDate ? daysBetween(lastDate, today()) : Infinity;

  let segment;
  if (orders === 0) segment = 'Weak';
  else if (totalSpent >= 10000 && daysSince <= 60) segment = 'Very Active';
  else if (totalSpent >= 2000 && daysSince <= 90) segment = 'Active';
  else if (daysSince <= 90) segment = 'Temporary';
  else segment = 'Weak';

  return { totalSpent, orders, lastDate, daysSince, segment };
}

// ---------------------------- Tabs / nav ----------------------------------
const PAGES = {
  dashboard:    { title: 'Dashboard',    sub: 'Overview of your solar business' },
  customers:    { title: 'Customers',    sub: 'Manage customers and segments' },
  inventory:    { title: 'Inventory',    sub: 'Panels, batteries, inverters' },
  sales:        { title: 'Sales',        sub: 'Cash and installment sales' },
  installments: { title: 'Installments', sub: 'Payment plans tracking' },
  finance:      { title: 'Finance',      sub: 'Income and expense receipts' },
  analytics:    { title: 'Analytics',    sub: 'Market and product insights' }
};

function showTab(name) {
  document.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== name));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.getElementById('pageTitle').textContent = PAGES[name].title;
  document.getElementById('pageSub').textContent = PAGES[name].sub;
  if (name === 'dashboard') renderDashboard();
  if (name === 'customers') renderCustomers();
  if (name === 'inventory') renderProducts();
  if (name === 'sales') renderSales();
  if (name === 'installments') renderInstallments();
  if (name === 'finance') renderFinance();
  if (name === 'analytics') renderAnalytics();
}

// ---------------------------- Toast & modals ------------------------------
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

// ---------------------------- Customers UI --------------------------------
function renderCustomers() {
  const search = document.getElementById('customerSearch').value.toLowerCase();
  const filter = document.getElementById('customerFilter').value;
  const tbody = document.getElementById('customerTable');
  const rows = DB.data.customers
    .map(c => ({ ...c, ...classifyCustomer(c) }))
    .filter(c => !filter || c.segment === filter)
    .filter(c => !search || (c.name + ' ' + (c.phone || '')).toLowerCase().includes(search))
    .sort((a, b) => b.totalSpent - a.totalSpent);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-slate-400 py-8">No customers found</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(c => `
    <tr>
      <td>
        <div class="font-medium">${escape(c.name)}</div>
        <div class="text-xs text-slate-500">${escape(c.email || '')}</div>
      </td>
      <td>${escape(c.phone || '-')}</td>
      <td class="font-semibold">${fmt(c.totalSpent)}</td>
      <td>${c.orders}</td>
      <td>${c.lastDate || '<span class="text-slate-400">never</span>'}</td>
      <td><span class="badge badge-${c.segment.replace(' ', '').toLowerCase()}">${c.segment}</span></td>
      <td class="text-right">
        <button class="btn btn-ghost text-xs" onclick="openCustomerModal('${c.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn btn-ghost text-xs" onclick="viewCustomer('${c.id}')"><i class="fas fa-eye"></i></button>
        <button class="btn btn-danger text-xs" onclick="deleteCustomer('${c.id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
}

function openCustomerModal(id) {
  const c = id ? DB.data.customers.find(x => x.id === id) : null;
  document.getElementById('customerModalTitle').textContent = c ? 'Edit customer' : 'New customer';
  document.getElementById('customerId').value = c ? c.id : '';
  document.getElementById('customerName').value = c ? c.name : '';
  document.getElementById('customerPhone').value = c ? c.phone || '' : '';
  document.getElementById('customerEmail').value = c ? c.email || '' : '';
  document.getElementById('customerAddress').value = c ? c.address || '' : '';
  document.getElementById('customerNotes').value = c ? c.notes || '' : '';
  openModal('customerModal');
}
function saveCustomer() {
  const name = document.getElementById('customerName').value.trim();
  if (!name) return toast('Name is required');
  const id = document.getElementById('customerId').value;
  const payload = {
    name,
    phone: document.getElementById('customerPhone').value.trim(),
    email: document.getElementById('customerEmail').value.trim(),
    address: document.getElementById('customerAddress').value.trim(),
    notes: document.getElementById('customerNotes').value.trim()
  };
  if (id) {
    Object.assign(DB.data.customers.find(c => c.id === id), payload);
  } else {
    DB.data.customers.push({ id: uid(), createdAt: today(), ...payload });
  }
  DB.save();
  closeModal('customerModal');
  toast('Customer saved');
  renderCustomers();
  populateSelectors();
}
function deleteCustomer(id) {
  if (!confirm('Delete this customer? Their sales history will be kept.')) return;
  DB.data.customers = DB.data.customers.filter(c => c.id !== id);
  DB.save();
  renderCustomers();
  populateSelectors();
}
function viewCustomer(id) {
  const c = DB.data.customers.find(x => x.id === id);
  const meta = classifyCustomer(c);
  const sales = DB.data.sales.filter(s => s.customerId === id).sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById('detailTitle').textContent = 'Customer · ' + c.name;
  document.getElementById('detailBody').innerHTML = `
    <div class="grid grid-cols-2 gap-3 mb-4 text-sm">
      <div><b>Phone:</b> ${escape(c.phone || '-')}</div>
      <div><b>Email:</b> ${escape(c.email || '-')}</div>
      <div class="col-span-2"><b>Address:</b> ${escape(c.address || '-')}</div>
      <div><b>Segment:</b> <span class="badge badge-${meta.segment.replace(' ', '').toLowerCase()}">${meta.segment}</span></div>
      <div><b>Total spent:</b> ${fmt(meta.totalSpent)}</div>
      <div><b>Orders:</b> ${meta.orders}</div>
      <div><b>Last purchase:</b> ${meta.lastDate || 'never'}</div>
    </div>
    <div class="font-semibold text-sm mb-2">Order history</div>
    ${sales.length === 0 ? '<div class="text-slate-400 text-sm">No orders yet</div>' :
      `<table><thead><tr><th>Invoice</th><th>Date</th><th>Type</th><th>Total</th></tr></thead><tbody>
        ${sales.map(s => `<tr><td>#${s.invoice}</td><td>${s.date}</td><td>${s.type}</td><td>${fmt(s.total)}</td></tr>`).join('')}
      </tbody></table>`}
  `;
  openModal('detailModal');
}

// ---------------------------- Products UI ---------------------------------
function renderProducts() {
  const search = document.getElementById('productSearch').value.toLowerCase();
  const cat = document.getElementById('productCategory').value;
  const tbody = document.getElementById('productTable');
  const rows = DB.data.products
    .filter(p => !cat || p.category === cat)
    .filter(p => !search || (p.name + ' ' + p.sku + ' ' + (p.brand || '')).toLowerCase().includes(search))
    .map(p => ({ ...p, sold: soldQty(p.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-slate-400 py-8">No products</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(p => {
    const low = p.stock <= p.reorderAt;
    return `
    <tr class="${low ? 'bg-red-50' : ''}">
      <td class="font-mono text-xs">${escape(p.sku)}</td>
      <td>
        <div class="font-medium">${escape(p.name)}</div>
        <div class="text-xs text-slate-500">${escape(p.brand || '')}</div>
      </td>
      <td><span class="pill bg-soft">${p.category}</span></td>
      <td>${escape(p.size || '-')}</td>
      <td>${fmt(p.cost || 0)}</td>
      <td class="font-semibold">${fmt(p.price)}</td>
      <td class="font-bold ${low ? 'text-red-600' : ''}">${p.stock}${low ? ' <i class="fas fa-triangle-exclamation ml-1"></i>' : ''}</td>
      <td>${p.reorderAt}</td>
      <td>${p.sold}</td>
      <td class="text-right">
        <button class="btn btn-ghost text-xs" onclick="openProductModal('${p.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn btn-danger text-xs" onclick="deleteProduct('${p.id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}
function soldQty(productId) {
  let total = 0;
  DB.data.sales.forEach(s => s.items.forEach(i => { if (i.productId === productId) total += i.qty; }));
  return total;
}
function openProductModal(id) {
  const p = id ? DB.data.products.find(x => x.id === id) : null;
  document.getElementById('productModalTitle').textContent = p ? 'Edit product' : 'New product';
  document.getElementById('productId').value = p ? p.id : '';
  document.getElementById('productSku').value = p ? p.sku : '';
  document.getElementById('productCat').value = p ? p.category : 'Panel';
  document.getElementById('productName').value = p ? p.name : '';
  document.getElementById('productSize').value = p ? p.size || '' : '';
  document.getElementById('productBrand').value = p ? p.brand || '' : '';
  document.getElementById('productCost').value = p ? p.cost || 0 : '';
  document.getElementById('productPrice').value = p ? p.price : '';
  document.getElementById('productStock').value = p ? p.stock : '';
  document.getElementById('productReorder').value = p ? p.reorderAt : 5;
  openModal('productModal');
}
function saveProduct() {
  const name = document.getElementById('productName').value.trim();
  const sku = document.getElementById('productSku').value.trim();
  const price = parseFloat(document.getElementById('productPrice').value);
  const stock = parseInt(document.getElementById('productStock').value);
  const reorderAt = parseInt(document.getElementById('productReorder').value) || 5;
  if (!name || !sku || isNaN(price) || isNaN(stock)) return toast('Please fill required fields');
  const id = document.getElementById('productId').value;
  const payload = {
    sku, name,
    category: document.getElementById('productCat').value,
    size: document.getElementById('productSize').value.trim(),
    brand: document.getElementById('productBrand').value.trim(),
    cost: parseFloat(document.getElementById('productCost').value) || 0,
    price, stock, reorderAt
  };
  if (id) {
    Object.assign(DB.data.products.find(p => p.id === id), payload);
  } else {
    DB.data.products.push({ id: uid(), createdAt: today(), ...payload });
  }
  DB.save();
  closeModal('productModal');
  toast('Product saved');
  renderProducts();
  populateSelectors();
  renderAlerts();
}
function deleteProduct(id) {
  if (!confirm('Delete this product?')) return;
  DB.data.products = DB.data.products.filter(p => p.id !== id);
  DB.save();
  renderProducts();
  populateSelectors();
}

// ---------------------------- Sales engine --------------------------------
let cart = []; // line items in active sale modal

function openSaleModal() {
  cart = [];
  document.getElementById('saleType').value = 'cash';
  document.getElementById('saleDownpayment').value = 0;
  document.getElementById('saleInstallments').value = 6;
  document.getElementById('saleFrequency').value = 'monthly';
  document.getElementById('saleNotes').value = '';
  document.getElementById('saleQty').value = 1;
  populateSelectors();
  toggleInstallmentFields();
  renderCart();
  openModal('saleModal');
}
function toggleInstallmentFields() {
  const isInst = document.getElementById('saleType').value === 'installment';
  document.getElementById('installmentFields').classList.toggle('hidden', !isInst);
}
function addLineItem() {
  const productId = document.getElementById('saleProduct').value;
  const qty = parseInt(document.getElementById('saleQty').value);
  if (!productId || !qty || qty < 1) return toast('Pick a product and qty');
  const product = DB.data.products.find(p => p.id === productId);
  if (!product) return;
  if (qty > product.stock) return toast(`Only ${product.stock} in stock`);
  const existing = cart.find(c => c.productId === productId);
  if (existing) {
    if (existing.qty + qty > product.stock) return toast(`Only ${product.stock} in stock`);
    existing.qty += qty;
  } else {
    cart.push({ productId, name: product.name, sku: product.sku, qty, price: product.price });
  }
  document.getElementById('saleQty').value = 1;
  renderCart();
}
function removeLineItem(idx) { cart.splice(idx, 1); renderCart(); }
function renderCart() {
  const div = document.getElementById('saleItems');
  if (cart.length === 0) { div.innerHTML = '<div class="text-slate-400 text-sm py-2 text-center">No items added yet</div>'; document.getElementById('saleTotal').textContent = '$0.00'; return; }
  let total = 0;
  div.innerHTML = `<table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th><th></th></tr></thead><tbody>
    ${cart.map((it, i) => { const sub = it.qty * it.price; total += sub; return `
      <tr><td>${escape(it.name)}<div class="text-xs text-slate-500">${escape(it.sku)}</div></td>
      <td>${it.qty}</td><td>${fmt(it.price)}</td><td class="font-semibold">${fmt(sub)}</td>
      <td><button class="text-red-500 hover:text-red-700" onclick="removeLineItem(${i})"><i class="fas fa-xmark"></i></button></td></tr>`; }).join('')}
  </tbody></table>`;
  document.getElementById('saleTotal').textContent = fmt(total);
}
function completeSale() {
  const customerId = document.getElementById('saleCustomer').value;
  if (!customerId) return toast('Select a customer');
  if (cart.length === 0) return toast('Add at least one item');

  const type = document.getElementById('saleType').value;
  const total = cart.reduce((s, i) => s + i.qty * i.price, 0);

  const sale = {
    id: uid(),
    invoice: ++DB.data.counters.invoice,
    date: today(),
    customerId,
    items: cart.map(i => ({ ...i })),
    total,
    type,
    notes: document.getElementById('saleNotes').value.trim(),
    paid: 0,
    schedule: []
  };

  if (type === 'cash') {
    sale.paid = total;
    sale.status = 'paid';
  } else {
    const down = Math.min(parseFloat(document.getElementById('saleDownpayment').value) || 0, total);
    const num = Math.max(parseInt(document.getElementById('saleInstallments').value) || 1, 1);
    const freq = document.getElementById('saleFrequency').value;
    const balance = total - down;
    const each = +(balance / num).toFixed(2);
    sale.paid = down;
    sale.schedule = [];
    let acc = 0;
    for (let i = 1; i <= num; i++) {
      const due = freq === 'monthly' ? addMonths(today(), i) : addDays(today(), i * 7);
      // last installment absorbs rounding
      const amt = i === num ? +(balance - acc).toFixed(2) : each;
      acc += amt;
      sale.schedule.push({ id: uid(), due, amount: amt, paid: false, paidDate: null, paidAmount: 0 });
    }
    sale.status = down >= total ? 'paid' : 'open';
  }

  // Decrement stock
  cart.forEach(item => {
    const p = DB.data.products.find(pp => pp.id === item.productId);
    if (p) p.stock = Math.max(0, p.stock - item.qty);
  });

  DB.data.sales.push(sale);
  DB.save();
  closeModal('saleModal');
  toast(`Sale #${sale.invoice} completed`);
  renderAlerts();
  showSaleReceipt(sale.id);
  renderSales();
}

function renderSales() {
  const search = document.getElementById('saleSearch').value.toLowerCase();
  const typeF = document.getElementById('saleTypeFilter').value;
  const tbody = document.getElementById('salesTable');
  const rows = DB.data.sales
    .filter(s => !typeF || s.type === typeF)
    .filter(s => {
      if (!search) return true;
      const cust = DB.data.customers.find(c => c.id === s.customerId);
      return ('#' + s.invoice + ' ' + (cust ? cust.name : '')).toLowerCase().includes(search);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.invoice - a.invoice);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-slate-400 py-8">No sales yet</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(s => {
    const cust = DB.data.customers.find(c => c.id === s.customerId);
    const itemCount = s.items.reduce((n, i) => n + i.qty, 0);
    const status = saleStatus(s);
    return `
    <tr>
      <td class="font-mono">#${s.invoice}</td>
      <td>${s.date}</td>
      <td>${escape(cust ? cust.name : '—')}</td>
      <td>${itemCount}</td>
      <td class="font-semibold">${fmt(s.total)}</td>
      <td><span class="pill ${s.type === 'cash' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}">${s.type}</span></td>
      <td>${fmt(s.paid)}</td>
      <td>${statusBadge(status)}</td>
      <td class="text-right">
        <button class="btn btn-ghost text-xs" onclick="showSaleReceipt('${s.id}')"><i class="fas fa-receipt"></i></button>
        <button class="btn btn-danger text-xs" onclick="deleteSale('${s.id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}
function saleStatus(s) {
  if (s.paid >= s.total) return 'paid';
  const overdue = (s.schedule || []).some(x => !x.paid && x.due < today());
  return overdue ? 'overdue' : 'open';
}
function statusBadge(st) {
  const map = {
    paid: 'bg-green-100 text-green-700',
    open: 'bg-amber-100 text-amber-700',
    overdue: 'bg-red-100 text-red-700'
  };
  return `<span class="pill ${map[st]}">${st}</span>`;
}
function deleteSale(id) {
  if (!confirm('Delete this sale? Stock will NOT be restored.')) return;
  DB.data.sales = DB.data.sales.filter(s => s.id !== id);
  DB.save();
  renderSales();
  renderInstallments();
}

function showSaleReceipt(id) {
  const s = DB.data.sales.find(x => x.id === id);
  const c = DB.data.customers.find(cc => cc.id === s.customerId);
  document.getElementById('detailTitle').textContent = `Invoice #${s.invoice}`;
  const itemRows = s.items.map(i => `<tr><td>${escape(i.name)}<div class="text-xs text-slate-500">${escape(i.sku)}</div></td><td>${i.qty}</td><td>${fmt(i.price)}</td><td class="font-semibold">${fmt(i.qty * i.price)}</td></tr>`).join('');
  let scheduleHtml = '';
  if (s.type === 'installment' && s.schedule.length) {
    scheduleHtml = `
      <div class="font-semibold text-sm mb-2 mt-4">Payment schedule</div>
      <table><thead><tr><th>#</th><th>Due</th><th>Amount</th><th>Status</th></tr></thead><tbody>
        ${s.schedule.map((p, i) => `<tr>
          <td>${i + 1}</td><td>${p.due}</td><td>${fmt(p.amount)}</td>
          <td>${p.paid ? `<span class="pill bg-green-100 text-green-700">paid ${p.paidDate || ''}</span>` :
                p.due < today() ? '<span class="pill bg-red-100 text-red-700">overdue</span>' :
                '<span class="pill bg-slate-100 text-slate-700">due</span>'}</td>
        </tr>`).join('')}
      </tbody></table>`;
  }

  document.getElementById('detailBody').innerHTML = `
    <div class="border-b border-slate-200 pb-3 mb-3">
      <div class="flex justify-between items-start">
        <div>
          <div class="text-2xl font-bold text-brand">MD Solar</div>
          <div class="text-xs text-slate-500">Solar panels &amp; battery solutions</div>
        </div>
        <div class="text-right">
          <div class="font-bold">Invoice #${s.invoice}</div>
          <div class="text-sm text-slate-500">${s.date}</div>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3 text-sm mb-3">
      <div><b>Customer:</b> ${escape(c ? c.name : '—')}</div>
      <div><b>Phone:</b> ${escape(c && c.phone ? c.phone : '-')}</div>
      <div><b>Sale type:</b> ${s.type}</div>
      <div><b>Status:</b> ${statusBadge(saleStatus(s))}</div>
    </div>
    <table>
      <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>
      <tbody>${itemRows}</tbody>
    </table>
    <div class="flex justify-end mt-3">
      <div class="w-72 space-y-1 text-sm">
        <div class="flex justify-between"><span>Total</span><b>${fmt(s.total)}</b></div>
        <div class="flex justify-between text-green-700"><span>Paid</span><b>${fmt(s.paid)}</b></div>
        <div class="flex justify-between text-amber-700 border-t pt-1"><span>Balance</span><b>${fmt(s.total - s.paid)}</b></div>
      </div>
    </div>
    ${s.notes ? `<div class="text-xs text-slate-500 mt-3"><b>Notes:</b> ${escape(s.notes)}</div>` : ''}
    ${scheduleHtml}
    <div class="text-xs text-slate-400 text-center mt-4">Thank you for your business · MD Solar CRM</div>
  `;
  openModal('detailModal');
}

// ---------------------------- Installments --------------------------------
function renderInstallments() {
  const tbody = document.getElementById('installmentTable');
  const rows = [];
  let outstanding = 0, overdueCount = 0, openCount = 0;
  const seen = new Set();

  DB.data.sales.forEach(s => {
    if (s.type !== 'installment') return;
    if (saleStatus(s) !== 'paid') { openCount++; seen.add(s.id); }
    s.schedule.forEach((p, i) => {
      if (!p.paid) {
        outstanding += p.amount;
        if (p.due < today()) overdueCount++;
      }
      rows.push({ saleId: s.id, idx: i, sale: s, payment: p });
    });
  });

  document.getElementById('instOpen').textContent = openCount;
  document.getElementById('instOutstanding').textContent = fmt(outstanding);
  document.getElementById('instOverdue').textContent = overdueCount;

  if (rows.length === 0) { tbody.innerHTML = `<tr><td colspan="6" class="text-center text-slate-400 py-8">No installment plans</td></tr>`; return; }

  rows.sort((a, b) => {
    if (a.payment.paid !== b.payment.paid) return a.payment.paid ? 1 : -1;
    return a.payment.due.localeCompare(b.payment.due);
  });

  tbody.innerHTML = rows.map(r => {
    const cust = DB.data.customers.find(c => c.id === r.sale.customerId);
    const status = r.payment.paid ? 'paid' : (r.payment.due < today() ? 'overdue' : 'due');
    return `
      <tr>
        <td class="font-mono">#${r.sale.invoice}</td>
        <td>${escape(cust ? cust.name : '—')}</td>
        <td>${r.payment.due}</td>
        <td>${fmt(r.payment.amount)}</td>
        <td>${statusBadge(status)}</td>
        <td class="text-right">
          ${r.payment.paid ? `<span class="text-xs text-slate-500">paid ${r.payment.paidDate || ''}</span>` :
            `<button class="btn btn-primary text-xs" onclick="openPayModal('${r.sale.id}', ${r.idx})"><i class="fas fa-dollar-sign mr-1"></i> Pay</button>`}
        </td>
      </tr>`;
  }).join('');
}

function openPayModal(saleId, idx) {
  const s = DB.data.sales.find(x => x.id === saleId);
  const p = s.schedule[idx];
  document.getElementById('payRef').value = JSON.stringify({ saleId, idx });
  document.getElementById('payAmount').value = p.amount.toFixed(2);
  document.getElementById('payDate').value = today();
  const cust = DB.data.customers.find(c => c.id === s.customerId);
  document.getElementById('payInfo').innerHTML = `Invoice <b>#${s.invoice}</b> · ${escape(cust ? cust.name : '')}<br>Due <b>${p.due}</b> · scheduled ${fmt(p.amount)}`;
  openModal('payModal');
}
function confirmPayment() {
  const ref = JSON.parse(document.getElementById('payRef').value);
  const amount = parseFloat(document.getElementById('payAmount').value);
  if (!amount || amount <= 0) return toast('Enter amount');
  const s = DB.data.sales.find(x => x.id === ref.saleId);
  const p = s.schedule[ref.idx];
  p.paid = true;
  p.paidDate = document.getElementById('payDate').value || today();
  p.paidAmount = amount;
  s.paid = +(s.paid + amount).toFixed(2);
  DB.save();
  closeModal('payModal');
  toast('Payment recorded');
  renderInstallments();
  renderSales();
  renderDashboardKPIs();
}

// ---------------------------- Finance / Expenses --------------------------
function openExpenseModal() {
  document.getElementById('expenseCategory').value = 'Inventory Purchase';
  document.getElementById('expenseDesc').value = '';
  document.getElementById('expenseAmount').value = '';
  document.getElementById('expenseDate').value = today();
  openModal('expenseModal');
}
function saveExpense() {
  const desc = document.getElementById('expenseDesc').value.trim();
  const amount = parseFloat(document.getElementById('expenseAmount').value);
  if (!desc || !amount) return toast('Description and amount required');
  const exp = {
    id: uid(),
    receipt: ++DB.data.counters.receipt,
    date: document.getElementById('expenseDate').value || today(),
    category: document.getElementById('expenseCategory').value,
    description: desc,
    amount
  };
  DB.data.expenses.push(exp);
  DB.save();
  closeModal('expenseModal');
  toast(`Expense receipt #${exp.receipt} created`);
  renderFinance();
  showExpenseReceipt(exp.id);
}
function renderFinance() {
  const tbody = document.getElementById('expenseTable');
  const income = totalIncome();
  const exp = DB.data.expenses.reduce((s, x) => s + x.amount, 0);
  document.getElementById('finIncome').textContent = fmt(income);
  document.getElementById('finExpenses').textContent = fmt(exp);
  const net = income - exp;
  const netEl = document.getElementById('finNet');
  netEl.textContent = fmt(net);
  netEl.className = 'text-2xl font-bold mt-2 ' + (net >= 0 ? 'text-green-600' : 'text-red-600');

  const rows = DB.data.expenses.slice().sort((a, b) => b.date.localeCompare(a.date) || b.receipt - a.receipt);
  if (rows.length === 0) { tbody.innerHTML = `<tr><td colspan="6" class="text-center text-slate-400 py-8">No expenses</td></tr>`; return; }
  tbody.innerHTML = rows.map(e => `
    <tr>
      <td class="font-mono">#${e.receipt}</td>
      <td>${e.date}</td>
      <td><span class="pill bg-soft">${e.category}</span></td>
      <td>${escape(e.description)}</td>
      <td class="font-semibold text-red-600">${fmt(e.amount)}</td>
      <td class="text-right">
        <button class="btn btn-ghost text-xs" onclick="showExpenseReceipt('${e.id}')"><i class="fas fa-receipt"></i></button>
        <button class="btn btn-danger text-xs" onclick="deleteExpense('${e.id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
}
function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  DB.data.expenses = DB.data.expenses.filter(e => e.id !== id);
  DB.save();
  renderFinance();
}
function showExpenseReceipt(id) {
  const e = DB.data.expenses.find(x => x.id === id);
  document.getElementById('detailTitle').textContent = `Expense receipt #${e.receipt}`;
  document.getElementById('detailBody').innerHTML = `
    <div class="border-b border-slate-200 pb-3 mb-3 flex justify-between items-start">
      <div>
        <div class="text-2xl font-bold text-brand">MD Solar</div>
        <div class="text-xs text-slate-500">Expense receipt</div>
      </div>
      <div class="text-right">
        <div class="font-bold">#${e.receipt}</div>
        <div class="text-sm text-slate-500">${e.date}</div>
      </div>
    </div>
    <table>
      <tbody>
        <tr><th>Category</th><td>${e.category}</td></tr>
        <tr><th>Description</th><td>${escape(e.description)}</td></tr>
        <tr><th>Amount</th><td class="font-bold text-red-600 text-xl">${fmt(e.amount)}</td></tr>
      </tbody>
    </table>
    <div class="text-xs text-slate-400 text-center mt-4">Auto-generated by MD Solar CRM</div>
  `;
  openModal('detailModal');
}
function totalIncome() {
  return DB.data.sales.reduce((s, x) => s + x.paid, 0);
}

// ---------------------------- Stock alerts --------------------------------
function renderAlerts() {
  const low = DB.data.products.filter(p => p.stock <= p.reorderAt);
  const count = low.length;
  const badge = document.getElementById('alertCount');
  if (count > 0) { badge.textContent = count; badge.classList.remove('hidden'); }
  else badge.classList.add('hidden');

  const list = document.getElementById('alertList');
  if (count === 0) { list.innerHTML = '<div class="text-slate-400 text-sm p-3 text-center">All products well stocked</div>'; return; }
  list.innerHTML = low.sort((a, b) => a.stock - b.stock).map(p => `
    <div class="flex items-center justify-between p-2 hover:bg-soft rounded">
      <div>
        <div class="font-medium text-sm">${escape(p.name)}</div>
        <div class="text-xs text-slate-500">${escape(p.sku)} · ${p.category}</div>
      </div>
      <div class="text-right">
        <div class="font-bold ${p.stock === 0 ? 'text-red-600' : 'text-amber-600'}">${p.stock} left</div>
        <div class="text-[10px] text-slate-400">reorder &le; ${p.reorderAt}</div>
      </div>
    </div>`).join('');
}

// ---------------------------- Dashboard -----------------------------------
let segChart, revChart, topChart, leastChart, catChart;

function renderDashboard() {
  renderDashboardKPIs();
  renderSegmentChart();
  renderRevenueChart();
  renderRecentSales();
  renderLowStockMini();
}
function renderDashboardKPIs() {
  document.getElementById('kpiCustomers').textContent = DB.data.customers.length;
  const revenue = totalIncome();
  document.getElementById('kpiRevenue').textContent = fmt(revenue);
  const outstanding = DB.data.sales.reduce((s, x) => s + (x.total - x.paid), 0);
  document.getElementById('kpiOutstanding').textContent = fmt(outstanding);
  const exp = DB.data.expenses.reduce((s, x) => s + x.amount, 0);
  const profit = revenue - exp;
  const el = document.getElementById('kpiProfit');
  el.textContent = fmt(profit);
  el.className = 'text-3xl font-bold mt-2 ' + (profit >= 0 ? 'text-green-600' : 'text-red-600');
}
function renderSegmentChart() {
  const counts = { 'Very Active': 0, 'Active': 0, 'Temporary': 0, 'Weak': 0 };
  DB.data.customers.forEach(c => counts[classifyCustomer(c).segment]++);
  if (segChart) segChart.destroy();
  segChart = new Chart(document.getElementById('segmentChart'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(counts),
      datasets: [{ data: Object.values(counts), backgroundColor: ['#f59e0b', '#10b981', '#3b82f6', '#ef4444'] }]
    },
    options: { plugins: { legend: { position: 'bottom' } } }
  });
}
function renderRevenueChart() {
  const buckets = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    buckets[d.toISOString().slice(0, 7)] = 0;
  }
  DB.data.sales.forEach(s => { const k = s.date.slice(0, 7); if (k in buckets) buckets[k] += s.paid; });
  if (revChart) revChart.destroy();
  revChart = new Chart(document.getElementById('revenueChart'), {
    type: 'bar',
    data: {
      labels: Object.keys(buckets),
      datasets: [{ label: 'Revenue', data: Object.values(buckets), backgroundColor: '#f59e0b', borderRadius: 6 }]
    },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}
function renderRecentSales() {
  const list = DB.data.sales.slice().sort((a, b) => b.date.localeCompare(a.date) || b.invoice - a.invoice).slice(0, 5);
  const div = document.getElementById('recentSales');
  if (list.length === 0) { div.innerHTML = '<div class="text-slate-400 text-sm">No sales yet</div>'; return; }
  div.innerHTML = list.map(s => {
    const c = DB.data.customers.find(cc => cc.id === s.customerId);
    return `<div class="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
      <div><div class="text-sm font-medium">#${s.invoice} · ${escape(c ? c.name : '—')}</div>
      <div class="text-xs text-slate-500">${s.date} · ${s.type}</div></div>
      <div class="text-right"><div class="font-semibold">${fmt(s.total)}</div>${statusBadge(saleStatus(s))}</div>
    </div>`;
  }).join('');
}
function renderLowStockMini() {
  const low = DB.data.products.filter(p => p.stock <= p.reorderAt).sort((a, b) => a.stock - b.stock).slice(0, 6);
  const div = document.getElementById('lowStockList');
  if (low.length === 0) { div.innerHTML = '<div class="text-slate-400 text-sm">All products well stocked</div>'; return; }
  div.innerHTML = low.map(p => `<div class="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
    <div><div class="text-sm font-medium">${escape(p.name)}</div>
    <div class="text-xs text-slate-500">${escape(p.sku)} · reorder ≤ ${p.reorderAt}</div></div>
    <div class="font-bold ${p.stock === 0 ? 'text-red-600' : 'text-amber-600'}">${p.stock} left</div>
  </div>`).join('');
}

// ---------------------------- Analytics -----------------------------------
function renderAnalytics() {
  const stats = {};
  DB.data.sales.forEach(s => s.items.forEach(i => {
    if (!stats[i.productId]) stats[i.productId] = { name: i.name, qty: 0, revenue: 0 };
    stats[i.productId].qty += i.qty;
    stats[i.productId].revenue += i.qty * i.price;
  }));
  // Include unsold products
  DB.data.products.forEach(p => { if (!stats[p.id]) stats[p.id] = { name: p.name, qty: 0, revenue: 0 }; });
  const arr = Object.values(stats);

  const top = arr.slice().sort((a, b) => b.qty - a.qty).slice(0, 6);
  const least = arr.slice().sort((a, b) => a.qty - b.qty).slice(0, 6);

  if (topChart) topChart.destroy();
  topChart = new Chart(document.getElementById('topChart'), {
    type: 'bar',
    data: { labels: top.map(t => t.name), datasets: [{ label: 'Units sold', data: top.map(t => t.qty), backgroundColor: '#10b981', borderRadius: 6 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false } } }
  });
  if (leastChart) leastChart.destroy();
  leastChart = new Chart(document.getElementById('leastChart'), {
    type: 'bar',
    data: { labels: least.map(t => t.name), datasets: [{ label: 'Units sold', data: least.map(t => t.qty), backgroundColor: '#3b82f6', borderRadius: 6 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false } } }
  });

  // Revenue by category
  const byCat = {};
  DB.data.sales.forEach(s => s.items.forEach(i => {
    const p = DB.data.products.find(pp => pp.id === i.productId);
    const cat = p ? p.category : 'Other';
    byCat[cat] = (byCat[cat] || 0) + i.qty * i.price;
  }));
  if (catChart) catChart.destroy();
  catChart = new Chart(document.getElementById('categoryChart'), {
    type: 'pie',
    data: { labels: Object.keys(byCat), datasets: [{ data: Object.values(byCat), backgroundColor: ['#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#8b5cf6'] }] },
    options: { plugins: { legend: { position: 'bottom' } } }
  });

  // Top customers
  const topCust = DB.data.customers
    .map(c => ({ ...c, ...classifyCustomer(c) }))
    .filter(c => c.totalSpent > 0)
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 8);
  const div = document.getElementById('topCustomers');
  if (topCust.length === 0) { div.innerHTML = '<div class="text-slate-400 text-sm">No customer data yet</div>'; return; }
  div.innerHTML = topCust.map((c, i) => `<div class="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
    <div class="flex items-center gap-3"><div class="w-7 h-7 rounded-full bg-brand text-white flex items-center justify-center text-xs font-bold">${i + 1}</div>
    <div><div class="font-medium text-sm">${escape(c.name)}</div>
    <div class="text-xs text-slate-500">${c.orders} orders · <span class="badge badge-${c.segment.replace(' ', '').toLowerCase()}">${c.segment}</span></div></div></div>
    <div class="font-semibold">${fmt(c.totalSpent)}</div>
  </div>`).join('');
}

// ---------------------------- Helpers -------------------------------------
function escape(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function populateSelectors() {
  const cs = document.getElementById('saleCustomer');
  if (cs) cs.innerHTML = '<option value="">— Select customer —</option>' +
    DB.data.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.id}">${escape(c.name)}${c.phone ? ' · ' + escape(c.phone) : ''}</option>`).join('');

  const ps = document.getElementById('saleProduct');
  if (ps) ps.innerHTML = '<option value="">— Select product —</option>' +
    DB.data.products.filter(p => p.stock > 0).slice().sort((a, b) => a.name.localeCompare(b.name))
      .map(p => `<option value="${p.id}">${escape(p.name)} (${escape(p.sku)}) · ${fmt(p.price)} · ${p.stock} in stock</option>`).join('');
}

// ---------------------------- Sample data ---------------------------------
function seedSample(d) {
  d.customers = [
    { id: 'c1', createdAt: '2025-09-01', name: 'Ahmed Al-Rashid', phone: '+964 750 111 0001', email: 'ahmed@example.com', address: 'Erbil', notes: '' },
    { id: 'c2', createdAt: '2025-10-15', name: 'Sara Mohammed',   phone: '+964 750 111 0002', email: 'sara@example.com',  address: 'Sulaymaniyah', notes: 'Referral' },
    { id: 'c3', createdAt: '2025-11-20', name: 'Karim Hussein',   phone: '+964 750 111 0003', email: 'karim@example.com', address: 'Duhok', notes: '' },
    { id: 'c4', createdAt: '2026-01-12', name: 'Layla Abbas',     phone: '+964 750 111 0004', email: 'layla@example.com', address: 'Erbil', notes: '' },
    { id: 'c5', createdAt: '2026-04-05', name: 'Omar Khalil',     phone: '+964 750 111 0005', email: 'omar@example.com',  address: 'Kirkuk', notes: '' },
    { id: 'c6', createdAt: '2026-05-01', name: 'Nadia Yusuf',     phone: '+964 750 111 0006', email: 'nadia@example.com', address: 'Erbil', notes: '' }
  ];

  d.products = [
    { id: 'p1', sku: 'PNL-450M', name: 'Mono Solar Panel 450W',  category: 'Panel',     size: '450W',  brand: 'SunMax',   cost: 180, price: 260, stock: 42, reorderAt: 10 },
    { id: 'p2', sku: 'PNL-550M', name: 'Mono Solar Panel 550W',  category: 'Panel',     size: '550W',  brand: 'SunMax',   cost: 220, price: 320, stock: 28, reorderAt: 10 },
    { id: 'p3', sku: 'PNL-250P', name: 'Poly Solar Panel 250W',  category: 'Panel',     size: '250W',  brand: 'EcoSolar', cost: 110, price: 170, stock: 4,  reorderAt: 8  },
    { id: 'p4', sku: 'BAT-100A', name: 'Lithium Battery 100Ah',  category: 'Battery',   size: '100Ah', brand: 'PowerCell',cost: 350, price: 520, stock: 18, reorderAt: 6  },
    { id: 'p5', sku: 'BAT-200A', name: 'Lithium Battery 200Ah',  category: 'Battery',   size: '200Ah', brand: 'PowerCell',cost: 620, price: 880, stock: 9,  reorderAt: 5  },
    { id: 'p6', sku: 'BAT-50G',  name: 'Gel Battery 50Ah',       category: 'Battery',   size: '50Ah',  brand: 'EcoCell',  cost: 90,  price: 150, stock: 2,  reorderAt: 5  },
    { id: 'p7', sku: 'INV-5KW',  name: 'Hybrid Inverter 5kW',    category: 'Inverter',  size: '5kW',   brand: 'VoltEdge', cost: 480, price: 720, stock: 12, reorderAt: 4  },
    { id: 'p8', sku: 'INV-3KW',  name: 'Off-grid Inverter 3kW',  category: 'Inverter',  size: '3kW',   brand: 'VoltEdge', cost: 280, price: 430, stock: 7,  reorderAt: 4  },
    { id: 'p9', sku: 'ACC-MNT',  name: 'Mounting Rail Kit',      category: 'Accessory', size: '4-panel', brand: 'SolarRail', cost: 35, price: 65, stock: 60, reorderAt: 15 },
    { id: 'p10',sku: 'ACC-CBL',  name: 'PV Cable 6mm² (50m)',    category: 'Accessory', size: '50m',   brand: 'SolarRail',cost: 28,  price: 48,  stock: 3,  reorderAt: 8  }
  ];

  const dt = (off) => { const x = new Date(); x.setDate(x.getDate() - off); return x.toISOString().slice(0, 10); };

  d.sales = [
    {
      id: 's1', invoice: 1001, date: dt(120), customerId: 'c1',
      items: [{ productId: 'p2', name: 'Mono Solar Panel 550W', sku: 'PNL-550M', qty: 12, price: 320 }, { productId: 'p7', name: 'Hybrid Inverter 5kW', sku: 'INV-5KW', qty: 1, price: 720 }],
      total: 12 * 320 + 720, type: 'cash', paid: 12 * 320 + 720, schedule: [], notes: 'Rooftop installation', status: 'paid'
    },
    {
      id: 's2', invoice: 1002, date: dt(80), customerId: 'c1',
      items: [{ productId: 'p4', name: 'Lithium Battery 100Ah', sku: 'BAT-100A', qty: 4, price: 520 }],
      total: 4 * 520, type: 'cash', paid: 4 * 520, schedule: [], notes: '', status: 'paid'
    },
    {
      id: 's3', invoice: 1003, date: dt(45), customerId: 'c2',
      items: [{ productId: 'p1', name: 'Mono Solar Panel 450W', sku: 'PNL-450M', qty: 8, price: 260 }, { productId: 'p4', name: 'Lithium Battery 100Ah', sku: 'BAT-100A', qty: 2, price: 520 }],
      total: 8 * 260 + 2 * 520, type: 'installment', paid: 1500, schedule: [
        { id: 'i1', due: dt(15), amount: 700, paid: true, paidDate: dt(15), paidAmount: 700 },
        { id: 'i2', due: dt(-15), amount: 700, paid: false, paidDate: null, paidAmount: 0 },
        { id: 'i3', due: dt(-45), amount: 700, paid: false, paidDate: null, paidAmount: 0 }
      ], notes: '', status: 'open'
    },
    {
      id: 's4', invoice: 1004, date: dt(20), customerId: 'c4',
      items: [{ productId: 'p9', name: 'Mounting Rail Kit', sku: 'ACC-MNT', qty: 2, price: 65 }, { productId: 'p10', name: 'PV Cable 6mm² (50m)', sku: 'ACC-CBL', qty: 1, price: 48 }],
      total: 2 * 65 + 48, type: 'cash', paid: 2 * 65 + 48, schedule: [], notes: '', status: 'paid'
    },
    {
      id: 's5', invoice: 1005, date: dt(8), customerId: 'c5',
      items: [{ productId: 'p1', name: 'Mono Solar Panel 450W', sku: 'PNL-450M', qty: 4, price: 260 }],
      total: 4 * 260, type: 'cash', paid: 4 * 260, schedule: [], notes: '', status: 'paid'
    },
    {
      id: 's6', invoice: 1006, date: dt(3), customerId: 'c6',
      items: [{ productId: 'p8', name: 'Off-grid Inverter 3kW', sku: 'INV-3KW', qty: 1, price: 430 }, { productId: 'p6', name: 'Gel Battery 50Ah', sku: 'BAT-50G', qty: 2, price: 150 }],
      total: 430 + 300, type: 'installment', paid: 200, schedule: [
        { id: 'i4', due: dt(-25), amount: 132.50, paid: false, paidDate: null, paidAmount: 0 },
        { id: 'i5', due: dt(-55), amount: 132.50, paid: false, paidDate: null, paidAmount: 0 },
        { id: 'i6', due: dt(-85), amount: 132.50, paid: false, paidDate: null, paidAmount: 0 },
        { id: 'i7', due: dt(-115), amount: 132.50, paid: false, paidDate: null, paidAmount: 0 }
      ], notes: 'New customer', status: 'open'
    }
  ];
  // Keep stock consistent with sample sales (already pre-decremented in declared stock above).

  d.expenses = [
    { id: 'e1', receipt: 5001, date: dt(60), category: 'Inventory Purchase', description: 'Container of 550W panels', amount: 8400 },
    { id: 'e2', receipt: 5002, date: dt(40), category: 'Rent', description: 'Warehouse rent April', amount: 1200 },
    { id: 'e3', receipt: 5003, date: dt(30), category: 'Salaries', description: 'Staff salaries', amount: 3500 },
    { id: 'e4', receipt: 5004, date: dt(15), category: 'Marketing', description: 'Facebook ads campaign', amount: 450 },
    { id: 'e5', receipt: 5005, date: dt(7),  category: 'Transport', description: 'Delivery fuel', amount: 220 }
  ];
  d.counters = { invoice: 1006, receipt: 5005 };
}

// ---------------------------- Init ----------------------------------------
function init() {
  DB.load();

  // nav
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.go)));

  // search/filter listeners
  document.getElementById('customerSearch').addEventListener('input', renderCustomers);
  document.getElementById('customerFilter').addEventListener('change', renderCustomers);
  document.getElementById('productSearch').addEventListener('input', renderProducts);
  document.getElementById('productCategory').addEventListener('change', renderProducts);
  document.getElementById('saleSearch').addEventListener('input', renderSales);
  document.getElementById('saleTypeFilter').addEventListener('change', renderSales);

  // alert dropdown
  document.getElementById('alertBtn').addEventListener('click', e => {
    e.stopPropagation();
    document.getElementById('alertDropdown').classList.toggle('hidden');
  });
  document.addEventListener('click', () => document.getElementById('alertDropdown').classList.add('hidden'));

  // reset / seed
  document.getElementById('resetBtn').addEventListener('click', () => {
    if (confirm('Erase all CRM data?')) { DB.reset(); renderAlerts(); showTab('dashboard'); toast('Data reset'); }
  });
  document.getElementById('seedBtn').addEventListener('click', () => {
    DB.data = { customers: [], products: [], sales: [], expenses: [], counters: { invoice: 1000, receipt: 5000 } };
    seedSample(DB.data); DB.save(); renderAlerts(); showTab('dashboard'); toast('Sample data reloaded');
  });

  // backdrop click closes modals
  document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.remove('show'); }));

  populateSelectors();
  renderAlerts();
  showTab('dashboard');
}

document.addEventListener('DOMContentLoaded', init);
