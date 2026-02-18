// ============================================================
// Sales Order Client Script
// ============================================================

frappe.ui.form.on('Sales Order', {
    refresh: function (frm) {
        // 1. Standard Fetch Logic
        frm.add_fetch('endcustomer', 'address_display', 'endcustomer_address');
        frm.add_fetch('endcustomer', 'customer_name', 'endcustomer_name');

        // ============================================================
        // ปุ่มที่ 1: Get NAV Items (แสดงเฉพาะ Draft)
        // ============================================================
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__('Get NAV Items'), function () {
                get_nav_items_logic(frm);
            }, __("Tools"));
        }

        // ============================================================
        // ปุ่มที่ 2: Compare NAV-ERP (แสดงทั้ง Draft และ Submit)
        // ============================================================
        if (frm.doc.docstatus === 0 || frm.doc.docstatus === 1) {
            frm.add_custom_button(__('Compare NAV-ERP'), function () {
                compare_nav_logic(frm);
            }, __("Tools"));
        }
    },

    // 3. Logic: Transaction Date -> Delivery Date
    transaction_date: function (frm) {
        if (frm.doc.transaction_date) {
            frm.set_value("delivery_date", frm.doc.transaction_date);
            frm.refresh_field("delivery_date");
        }
    }
});

// ============================================================
// FUNCTION 1: Logic สำหรับดึงข้อมูล (Get NAV Items)
// ============================================================
function get_nav_items_logic(frm) {
    let nav_ref_val = frm.doc.nav_ref;

    if (!nav_ref_val) {
        frappe.msgprint({
            title: 'ข้อผิดพลาด',
            message: 'กรุณากรอกข้อมูลในช่อง <b>NAV Reference Number </b> ก่อนดึงข้อมูล',
            indicator: 'red'
        });
        return;
    }

    let fetched_nav_data = [];

    let d = new frappe.ui.Dialog({
        title: `โปรดตรวจสอบความถูกต้อง ใน NAV อีกครั้ง (${nav_ref_val})`,
        size: 'large',
        fields: [
            {
                label: 'NAV SO Number',
                fieldname: 'so_no',
                fieldtype: 'Data',
                default: nav_ref_val,
                read_only: 1,
                reqd: 1
            },
            {
                fieldtype: 'Button',
                label: 'โหลดข้อมูลใหม่ (Reload)',
                fieldname: 'btn_search',
                click: function () {
                    run_search(d.get_value('so_no'));
                }
            },
            {
                fieldtype: 'HTML',
                fieldname: 'preview_area',
                options: '<div class="text-center p-4">⏳ กำลังเชื่อมต่อฐานข้อมูล NAV...</div>'
            }
        ],
        primary_action_label: ' ยืนยันนำเข้าข้อมูล (Import)',
        primary_action: function () {
            if (fetched_nav_data.length === 0) {
                frappe.msgprint('ไม่พบข้อมูลที่จะนำเข้า');
                return;
            }
            import_data_to_grid(frm, fetched_nav_data);
            d.hide();
        }
    });

    d.get_primary_btn().prop('disabled', true);
    d.show();
    run_search(nav_ref_val);

    function run_search(so_no) {
        d.fields_dict.preview_area.$wrapper.html('<div class="text-center p-4">⏳ กำลังดึงข้อมูล...</div>');
        $.ajax({
            url: "http://192.168.50.119:8888/naverpdn/197/api_get_so.php",
            type: "GET",
            data: { so_no: so_no },
            dataType: "json",
            success: function (response) {
                if (response.status === 'success' && response.data.length > 0) {
                    fetched_nav_data = response.data;
                    render_preview_table(d, response.data);
                    d.get_primary_btn().prop('disabled', false);
                } else {
                    fetched_nav_data = [];
                    d.fields_dict.preview_area.$wrapper.html(`
                        <div class="alert alert-danger text-center">
                            ❌ ${response.message || 'ไม่พบข้อมูลในระบบ NAV'}
                        </div>
                    `);
                    d.get_primary_btn().prop('disabled', true);
                }
            },
            error: function (xhr) {
                d.fields_dict.preview_area.$wrapper.html(`<div class="alert alert-danger">Error: เชื่อมต่อ Server ไม่ได้ (${xhr.statusText})</div>`);
            }
        });
    }
}

function render_preview_table(dialog, data) {
    let rows = '';
    let total_qty = 0;
    let total_amt = 0;

    data.forEach((item, index) => {
        let amount = parseFloat(item.qty) * parseFloat(item.rate);
        total_qty += parseFloat(item.qty);
        total_amt += amount;

        rows += `
            <tr>
                <td>${index + 1}</td>
                <td><b>${item.item_code}</b></td>
                <td class="text-right">${parseFloat(item.qty).toLocaleString()}</td>
                <td class="text-right">${parseFloat(item.rate).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td class="text-right">${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
            </tr>
        `;
    });

    let html = `
        <div style="max-height: 400px; overflow-y: auto;">
            <table class="table table-bordered table-striped table-sm" style="font-size: 12px;">
                <thead class="thead-light" style="position: sticky; top: 0; background: #eee;">
                    <tr>
                        <th width="5%">#</th>
                        <th width="35%">Item Code</th>
                        <th width="15%" class="text-right">Qty</th>
                        <th width="20%" class="text-right">Rate</th>
                        <th width="25%" class="text-right">Amount</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
                <tfoot>
                    <tr class="font-weight-bold" style="background-color: #f8f9fa;">
                        <td colspan="2" class="text-right">Total:</td>
                        <td class="text-right">${total_qty.toLocaleString()}</td>
                        <td></td>
                        <td class="text-right">${total_amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    </tr>
                </tfoot>
            </table>
        </div>
    `;
    dialog.fields_dict.preview_area.$wrapper.html(html);
}

function import_data_to_grid(frm, data) {
    frappe.show_alert({ message: 'กำลังตรวจสอบ Item Codes...', indicator: 'orange' });
    let item_codes = data.map(d => d.item_code);

    frappe.db.get_list('Item', {
        filters: { 'item_code': ['in', item_codes] },
        fields: ['item_code', 'item_name', 'description', 'stock_uom']
    }).then(item_details => {
        let item_map = {};
        item_details.forEach(i => { item_map[i.item_code] = i; });

        let missing_items = data.filter(d => !item_map[d.item_code]);
        let valid_data = data.filter(d => item_map[d.item_code]);

        frm.clear_table('items');

        valid_data.forEach(d => {
            let row = frm.add_child('items');
            row.item_code = d.item_code;
            row.qty = d.qty;
            row.rate = d.rate;
            row.delivery_date = frm.doc.delivery_date;

            let info = item_map[d.item_code];
            row.item_name = info.item_name;
            row.description = info.description;
            row.uom = info.stock_uom;
            row.conversion_factor = 1;
        });

        frm.refresh_field('items');

        // ============================================================
        // แจ้งผลสรุป
        // ============================================================
        if (missing_items.length > 0) {
            let missing_list = missing_items.map(d =>
                `<li><b>${d.item_code}</b> (Qty: ${parseFloat(d.qty).toLocaleString()})</li>`
            ).join('');

            frappe.msgprint({
                title: 'โปรดแจ้ง PM ในการสร้าง Path Item ให้ครบถ้วน',
                message: `
                    นำเข้าสำเร็จ <b>${valid_data.length} รายการ</b><br><br>
                    <b class="text-danger">❌ ไม่พบ ${missing_items.length} รายการต่อไปนี้ใน ERPNext (ข้ามไป):</b>
                    <ul style="margin-top:8px;">${missing_list}</ul>
                    <small class="text-muted">กรุณาสร้าง Item เหล่านี้ในระบบ แล้วดึงข้อมูลใหม่อีกครั้ง</small>
                `,
                indicator: 'orange'
            });
        } else {
            frappe.msgprint({
                title: '✅ นำเข้าสำเร็จ',
                message: `นำเข้า <b>${valid_data.length} รายการ</b> เรียบร้อยแล้ว`,
                indicator: 'green'
            });
        }
    });
}

// ============================================================
// FUNCTION 2: Logic สำหรับเปรียบเทียบ (Compare NAV-ERP)
// ============================================================
function compare_nav_logic(frm) {
    let nav_ref = frm.doc.nav_ref;

    if (!nav_ref) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'กรุณาระบุเลข NAV SO ในช่อง <b>NAV Ref</b> ก่อนครับ', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังดึงข้อมูลจาก NAV มาเทียบ...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/naverpdn/197/api_get_so.php",
        type: "GET",
        data: { so_no: nav_ref },
        dataType: "json",
        success: function (response) {
            if (response.status !== 'success' || !response.data) {
                frappe.msgprint({ title: 'Error', message: 'ไม่พบข้อมูลของเลขที่: ' + nav_ref + ' ในระบบ NAV', indicator: 'red' });
                return;
            }
            show_comparison_dialog(response.data, frm.doc.items);
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Connection Error', message: 'เชื่อมต่อ PHP ไม่ได้', indicator: 'red' });
        }
    });
}

function show_comparison_dialog(nav_data, erp_items) {
    class ItemSummary {
        constructor() { this.qty = 0; this.amount = 0; }
        add(qty, rate) {
            this.qty += parseFloat(qty);
            this.amount += (parseFloat(qty) * parseFloat(rate));
        }
        get avg_rate() {
            return this.qty > 0 ? (this.amount / this.qty) : 0;
        }
    }

    let nav_map = {};
    let erp_map = {};
    let all_items = new Set();

    nav_data.forEach(d => {
        if (!nav_map[d.item_code]) nav_map[d.item_code] = new ItemSummary();
        nav_map[d.item_code].add(d.qty, d.rate);
        all_items.add(d.item_code);
    });

    erp_items.forEach(d => {
        if (!erp_map[d.item_code]) erp_map[d.item_code] = new ItemSummary();
        erp_map[d.item_code].add(d.qty, d.rate);
        all_items.add(d.item_code);
    });

    let rows = '';
    let is_all_match = true;
    let sum_nav_qty = 0; let sum_erp_qty = 0;
    let sum_nav_amt = 0; let sum_erp_amt = 0;

    Array.from(all_items).sort().forEach((item_code, index) => {
        let n = nav_map[item_code] || new ItemSummary();
        let e = erp_map[item_code] || new ItemSummary();

        sum_nav_qty += n.qty;
        sum_erp_qty += e.qty;
        sum_nav_amt += n.amount;
        sum_erp_amt += e.amount;

        let qty_match = (Math.abs(n.qty - e.qty) < 0.01);
        let amt_match = (Math.abs(n.amount - e.amount) < 1.00);

        let row_class = '';
        let status_icon = '';
        let rate_display_n = n.qty > 0 ? n.avg_rate : 0;
        let rate_display_e = e.qty > 0 ? e.avg_rate : 0;

        if (n.qty === 0) {
            row_class = 'bg-warning-light'; status_icon = '❌ Item นี้ ไม่มีใน NAV ใบนี้'; is_all_match = false;
        } else if (e.qty === 0) {
            row_class = 'bg-danger-light'; status_icon = '❌ Item นี้ยังไม่ได้ใส่ใน ERP'; is_all_match = false;
        } else if (!qty_match) {
            row_class = 'text-danger font-weight-bold'; status_icon = '❌ จำนวนผิด'; is_all_match = false;
        } else if (!amt_match) {
            row_class = 'text-warning font-weight-bold'; status_icon = '❌ ราคาผิด'; is_all_match = false;
        } else {
            row_class = 'text-success'; status_icon = '✅ ถูกต้อง (ควรเช็คด้วยตัวเองอีกครั้ง)';
        }

        const val_diff = (v1, v2) => {
            if (Math.abs(v1 - v2) > 0.01) return `<span class="text-danger bg-white px-1 rounded border border-danger">${v2.toLocaleString()}</span>`;
            return v2.toLocaleString();
        };

        rows += `
            <tr class="${row_class === 'text-success' ? '' : 'table-warning'}">
                <td>${index + 1}</td>
                <td><b>${item_code}</b></td>
                <td class="text-right text-muted" style="background-color:#f9f9f9; border-right: 2px solid #ddd;">
                    ${n.qty > 0 ? n.qty.toLocaleString() : '-'} <br>
                    <small>Avg: ${rate_display_n.toLocaleString(undefined, { minimumFractionDigits: 2 })}</small>
                </td>
                <td class="text-right">
                    ${val_diff(n.qty, e.qty)} <br>
                    <small>Avg: ${rate_display_e.toLocaleString(undefined, { minimumFractionDigits: 2 })}</small>
                </td>
                <td class="text-center small">${status_icon}</td>
            </tr>
        `;
    });

    let header_status = is_all_match
        ? `<div class="alert alert-success text-center">✅ ข้อมูลตรงกัน "ควรตรวจสอบด้วยตัวเองอีกครั้ง"</div>`
        : `<div class="alert alert-danger text-center">⚠️ พบรายการไม่ตรงกัน กรุณาตรวจสอบ</div>`;

    let total_class = (Math.abs(sum_nav_qty - sum_erp_qty) < 0.01) ? 'text-success' : 'text-danger';

    let d = new frappe.ui.Dialog({
        title: '⚖️ ผลการเปรียบเทียบ (NAV vs ERPNext)',
        size: 'large',
        fields: [{
            fieldtype: 'HTML',
            options: `
                ${header_status}
                <div style="max-height: 500px; overflow-y: auto;">
                    <table class="table table-bordered table-sm" style="font-size: 13px;">
                        <thead class="thead-dark" style="position: sticky; top: 0;">
                            <tr>
                                <th width="5%">#</th>
                                <th width="30%">Item Code</th>
                                <th width="25%" class="text-right">NAV (รวม)</th>
                                <th width="25%" class="text-right">ERP (รวม)</th>
                                <th width="15%" class="text-center">ผลลัพธ์</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                        <tfoot style="background-color: #f8f9fa; font-weight: bold; border-top: 2px solid #333;">
                            <tr>
                                <td colspan="2" class="text-right">Total Qty:</td>
                                <td class="text-right text-primary">${sum_nav_qty.toLocaleString()}</td>
                                <td class="text-right ${total_class}">${sum_erp_qty.toLocaleString()}</td>
                                <td class="text-center text-muted small">Diff: ${(sum_erp_qty - sum_nav_qty).toLocaleString()}</td>
                            </tr>
                            <tr class="small text-muted">
                                <td colspan="2" class="text-right">Total Amount:</td>
                                <td class="text-right">${sum_nav_amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                <td class="text-right">${sum_erp_amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            `
        }],
        primary_action_label: 'ปิดหน้าต่าง',
        primary_action: function () { d.hide(); }
    });
    d.show();
}