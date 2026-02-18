// ============================================================
// 1. Fetch Customer Address & Standard Fetch
// ============================================================

cur_frm.add_fetch('endcustomer', 'address_display', 'endcustomer_address');
cur_frm.add_fetch('endcustomer', 'customer_name', 'endcustomer_name');
cur_frm.add_fetch('supplier', 'supplier_name', 'supplier_name');

frappe.ui.form.on('Purchase Order', {
    partner_customer_name: function (frm) {
        if (!frm.doc.partner_customer_name) {
            frm.set_value('partner_customer_name', '');
            frm.set_value('partner_name', '');
            frm.set_value('partner_customer_address', '');
            frm.set_value('partner_customer_full_address', '');
            return;
        }
        frappe.call({
            method: 'frappe.client.get',
            args: { doctype: 'Customer', name: frm.doc.partner_customer_name },
            callback: function (res) {
                const customer = res.message;
                frm.set_value('partner_customer_name', customer.name);
                frm.set_value('partner_name', customer.customer_name);
                frm.set_value('partner_customer_address', customer.customer_primary_address);
            }
        });
    },

    partner_customer_address: function (frm) {
        if (frm.doc.partner_customer_address) {
            frappe.call({
                method: 'frappe.contacts.doctype.address.address.get_address_display',
                args: { "address_dict": frm.doc.partner_customer_address },
                callback: function (r) {
                    if (r.message) frm.set_value('partner_customer_full_address', r.message);
                }
            });
        } else {
            frm.set_value('partner_customer_full_address', '');
        }
    },

    refresh: function (frm) {
        // 1. ปุ่ม Get NAV Items (แสดงเฉพาะ Draft เท่านั้น เพราะต้องแก้ data)
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__('Get NAV Items'), function () {
                get_nav_po_items(frm);
            }, __("Tools"));
        }

        // 2. ปุ่ม Compare NAV (แสดงตลอด ทั้ง Draft และ Submit)
        if (frm.doc.docstatus === 0 || frm.doc.docstatus === 1) {
            frm.add_custom_button(__(' Compare NAV'), function () {
                compare_nav_po(frm);
            }, __("Tools"));
        }
    }
});

// ============================================================
// 2. Logic: Get NAV Items
// ============================================================

function get_nav_po_items(frm) {
    let po_no = frm.doc.nav_ref;

    if (!po_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'กรุณากรอกเลขที่เอกสาร NAV ในช่อง <b>NAV Ref</b> ก่อนครับ', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: 'กำลังดึงข้อมูล PO จาก NAV...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_po.php",
        type: "GET",
        data: { po_no: po_no },
        dataType: "json",
        success: function (response) {
            if (response.status === 'success') {
                show_preview_dialog(frm, response.data);
            } else {
                frappe.msgprint({ title: 'ไม่พบข้อมูล', message: response.message, indicator: 'red' });
            }
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Error', message: 'เชื่อมต่อ API ไม่ได้', indicator: 'red' });
        }
    });
}

function show_preview_dialog(frm, data) {
    let rows = '';
    let total_qty = 0;
    let total_amt = 0;

    data.forEach((item, index) => {
        let qty = parseFloat(item.qty);
        let cost = parseFloat(item.cost);
        let amount = qty * cost;
        total_qty += qty;
        total_amt += amount;

        rows += `
            <tr>
                <td>${index + 1}</td>
                <td><b>${item.item_code}</b><br><small class="text-muted">${item.description || ''}</small></td>
                <td class="text-right">${qty.toLocaleString()}</td>
                <td class="text-right">${cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td class="text-right">${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
            </tr>
        `;
    });

    let d = new frappe.ui.Dialog({
        title: `ตรวจสอบข้อมูลจาก NAV โปรดตรวจสอบความถูกต้องอีกครั้ง (${frm.doc.nav_ref})`,
        size: 'large',
        fields: [{
            fieldtype: 'HTML',
            options: `
                <div style="max-height: 400px; overflow-y: auto;">
                    <table class="table table-bordered table-sm" style="font-size: 12px;">
                        <thead class="thead-light" style="position: sticky; top: 0; background: #eee;">
                            <tr>
                                <th width="5%">#</th>
                                <th width="45%">Item</th>
                                <th width="15%" class="text-right">Qty</th>
                                <th width="15%" class="text-right">Cost</th>
                                <th width="20%" class="text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                        <tfoot>
                            <tr style="font-weight: bold; background-color: #f8f9fa;">
                                <td colspan="2" class="text-right">รวม:</td>
                                <td class="text-right">${total_qty.toLocaleString()}</td>
                                <td></td>
                                <td class="text-right">${total_amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>`
        }],
        primary_action_label: 'ยืนยันนำเข้าข้อมูล',
        primary_action: function () {
            import_data_to_grid(frm, data);
            d.hide();
        }
    });
    d.show();
}

// ============================================================
// ✅ แก้ไขหลัก: ใช้ frappe.call get ทีละ item แทน get_list
// เพราะ get_list filter ['in', ...] มีปัญหากับ item_code
// ที่มีขีด (-) หรือตัวพิเศษใน ERPNext v13
// ============================================================
function import_data_to_grid(frm, data) {
    frappe.show_alert({ message: 'กำลังนำเข้าข้อมูล...', indicator: 'blue' });

    frm.clear_table('items');

    let default_schedule_date = frm.doc.transaction_date || frappe.datetime.get_today();

    // สร้าง Promise สำหรับแต่ละ item_code เพื่อ fetch ข้อมูลจาก ERPNext
    let fetch_promises = data.map(row => {
        let raw_code = String(row.item_code).trim();
        return new Promise((resolve) => {
            frappe.call({
                method: 'frappe.client.get',
                args: {
                    doctype: 'Item',
                    name: raw_code
                },
                callback: function (r) {
                    if (r.message) {
                        resolve({ code: raw_code, info: r.message, found: true });
                    } else {
                        resolve({ code: raw_code, info: null, found: false });
                    }
                },
                error: function () {
                    resolve({ code: raw_code, info: null, found: false });
                }
            });
        });
    });

    Promise.all(fetch_promises).then(results => {
        // สร้าง item_map จากผลลัพธ์ที่ได้
        let item_map = {};
        results.forEach(r => {
            if (r.found && r.info) {
                item_map[r.code] = r.info;
            }
        });

        let missing_items = [];

        data.forEach(row => {
            let child = frm.add_child('items');
            let raw_code = String(row.item_code).trim();
            let qty = parseFloat(row.qty);
            let cost = parseFloat(row.cost);
            let amount = qty * cost;

            child.item_code = raw_code;
            child.qty = qty;
            child.schedule_date = default_schedule_date;
            child.rate = cost;
            child.amount = amount;
            child.base_rate = cost;
            child.base_amount = amount;

            if (item_map[raw_code]) {
                let info = item_map[raw_code];
                child.item_name = info.item_name;
                child.description = info.description;
                child.uom = info.stock_uom;
                child.conversion_factor = 1;
            } else {
                child.description = row.description;
                child.uom = row.uom || 'Unit';
                child.item_name = row.description;
                missing_items.push(raw_code);
            }
        });

        frm.refresh_field('items');

        if (missing_items.length > 0) {
            frappe.msgprint({
                title: 'Warning',
                message: `ไม่พบ Item ในระบบ ERPNext: <br> ${missing_items.join(', ')}`,
                indicator: 'orange'
            });
        } else {
            frappe.msgprint({
                title: 'Success',
                message: `นำเข้าข้อมูลสำเร็จ ${data.length} รายการ`,
                indicator: 'green'
            });
        }
    });
}

// ============================================================
// 3. Logic: Compare NAV (ฟีเจอร์ใหม่)
// ============================================================
function compare_nav_po(frm) {
    let po_no = frm.doc.nav_ref;
    if (!po_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'ไม่พบเลข NAV Ref', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังเปรียบเทียบข้อมูล...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_po.php",
        type: "GET",
        data: { po_no: po_no },
        dataType: "json",
        success: function (response) {
            if (response.status === 'success') {
                render_comparison_table(response.data, frm.doc.items);
            } else {
                frappe.msgprint({ title: 'Error', message: 'ไม่พบข้อมูลใน NAV มาเทียบ', indicator: 'red' });
            }
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Error', message: 'เชื่อมต่อ API ไม่ได้', indicator: 'red' });
        }
    });
}

function render_comparison_table(nav_data, erp_items) {

    let group_data = (items, is_nav) => {
        let map = {};
        items.forEach(i => {
            let code = String(is_nav ? i.item_code : i.item_code).trim();
            let qty = parseFloat(is_nav ? i.qty : i.qty) || 0;
            let rate = parseFloat(is_nav ? i.cost : i.rate) || 0;

            if (!map[code]) map[code] = { qty: 0, rate: 0 };
            map[code].qty += qty;
            map[code].rate = rate;
        });
        return map;
    };

    let nav_map = group_data(nav_data, true);
    let erp_map = group_data(erp_items, false);
    let all_items = new Set([...Object.keys(nav_map), ...Object.keys(erp_map)]);

    let rows = '';
    let has_error = false;

    Array.from(all_items).sort().forEach((code, index) => {
        let n = nav_map[code] || { qty: 0, rate: 0 };
        let e = erp_map[code] || { qty: 0, rate: 0 };

        let status = '';
        let row_class = '';
        let qty_diff = Math.abs(n.qty - e.qty) > 0.001;
        let rate_diff = Math.abs(n.rate - e.rate) > 0.01;

        if (n.qty > 0 && e.qty === 0) {
            status = '<span class="text-danger">❌ Item นี้ยังไม่ใส่ใน ERP</span>';
            row_class = 'bg-danger-light';
            has_error = true;
        } else if (n.qty === 0 && e.qty > 0) {
            status = '<span class="text-warning">❌ Item นี้ผิด</span>';
            row_class = 'bg-warning-light';
            has_error = true;
        } else if (qty_diff) {
            status = '<span class="text-danger">❗ จำนวนผิด</span>';
            row_class = 'text-danger font-weight-bold';
            has_error = true;
        } else if (rate_diff) {
            status = '<span class="text-warning">💰 ราคาผิด</span>';
            row_class = 'text-warning font-weight-bold';
            has_error = true;
        } else {
            status = '<span class="text-success">✅ Match</span>';
        }

        rows += `
            <tr class="${row_class}">
                <td>${index + 1}</td>
                <td><b>${code}</b></td>
                <td class="text-right">${n.qty.toLocaleString()}</td>
                <td class="text-right" style="border-right: 2px solid #ddd;">${n.rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td class="text-right">${e.qty.toLocaleString()}</td>
                <td class="text-right">${e.rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td class="text-center small">${status}</td>
            </tr>
        `;
    });

    let title_status = has_error ? '⚠️ พบความแตกต่าง' : '✅ ข้อมูลตรงกันสมบูรณ์';

    let d = new frappe.ui.Dialog({
        title: `ผลการเปรียบเทียบ: ${title_status}`,
        size: 'large',
        fields: [{
            fieldtype: 'HTML',
            options: `
                <table class="table table-bordered table-sm" style="font-size: 13px;">
                    <thead class="thead-dark">
                        <tr>
                            <th rowspan="2" width="5%">#</th>
                            <th rowspan="2" width="25%">Item Code</th>
                            <th colspan="2" class="text-center bg-info text-white">NAV</th>
                            <th colspan="2" class="text-center bg-primary text-white">ERPNext</th>
                            <th rowspan="2" width="15%" class="text-center">ผลลัพธ์</th>
                        </tr>
                        <tr>
                            <th class="text-right">Qty</th>
                            <th class="text-right" style="border-right: 2px solid #ddd;">Cost</th>
                            <th class="text-right">Qty</th>
                            <th class="text-right">Rate</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            `
        }],
        primary_action_label: 'ปิด',
        primary_action: function () { d.hide(); }
    });
    d.show();
}