frappe.ui.form.on('Purchase Receipt', {
    refresh: function (frm) {
        // ปุ่ม Import (ทำงานเฉพาะตอน Draft)
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__('Get NAV Items'), function () {
                get_nav_pr_items(frm);
            }, __("Tools"));
        }

        // ปุ่ม Compare (ทำงานตลอดเวลา)
        frm.add_custom_button(__('⚖️ Compare NAV'), function () {
            compare_nav_pr(frm);
        }, __("Tools"));
    }
});

// ============================================================
// 1. ฟังก์ชั่นดึงข้อมูล (Import)
// ============================================================
function get_nav_pr_items(frm) {
    // ใช้ช่อง nav_ref ในการอ้างอิงเลขที่เอกสาร NAV
    let pr_no = frm.doc.nav_ref;

    if (!pr_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'กรุณากรอกเลขที่เอกสาร NAV ในช่อง <b>NAV Ref</b> ก่อนครับ', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังดึงข้อมูล PR จาก NAV...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_pr.php",
        type: "GET",
        data: { pr_no: pr_no },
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

// ============================================================
// 2. ฟังก์ชั่นเปรียบเทียบ (Compare)
// ============================================================
function compare_nav_pr(frm) {
    let pr_no = frm.doc.nav_ref;
    if (!pr_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'ไม่พบเลข NAV Ref', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังเปรียบเทียบข้อมูล...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_pr.php",
        type: "GET",
        data: { pr_no: pr_no },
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

    // Group Data
    let group_data = (items, is_nav) => {
        let map = {};
        items.forEach(i => {
            let code = (is_nav ? i.item_code : i.item_code) || "";
            code = String(code).trim();

            let qty = parseFloat(is_nav ? i.qty : i.qty) || 0;
            // Purchase Receipt ใน ERPNext ใช้ rate หรือ valuation_rate แล้วแต่การตั้งค่า
            // แต่ปกติช่องที่แก้ได้คือ rate (ถ้าอนุญาต)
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
            status = '<span class="text-danger">❌ Missing in ERP</span>';
            row_class = 'bg-danger-light';
            has_error = true;
        } else if (n.qty === 0 && e.qty > 0) {
            status = '<span class="text-warning">⚠️ Extra in ERP</span>';
            row_class = 'bg-warning-light';
            has_error = true;
        } else if (qty_diff) {
            status = '<span class="text-danger">❗ Qty Mismatch</span>';
            row_class = 'text-danger font-weight-bold';
            has_error = true;
        } else if (rate_diff) {
            status = '<span class="text-warning">💰 Cost Mismatch</span>';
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
                            <th colspan="2" class="text-center bg-info text-white">NAV (PR)</th>
                            <th colspan="2" class="text-center bg-primary text-white">ERPNext (PR)</th>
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

// ============================================================
// 3. ฟังก์ชั่นย่อยสำหรับ Import (Preview & Add to Grid)
// ============================================================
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
                <td><b>${item.item_code}</b><br><small class="text-muted">${item.description}</small></td>
                <td class="text-right">${qty.toLocaleString()}</td>
                <td class="text-right">${cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td class="text-right">${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
            </tr>
        `;
    });

    let html_content = `
        <div style="max-height: 400px; overflow-y: auto;">
            <table class="table table-bordered table-sm" style="font-size: 12px;">
                <thead class="thead-light">
                    <tr>
                        <th>#</th><th>Item</th><th class="text-right">Qty</th><th class="text-right">Cost</th><th class="text-right">Amount</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
                <tfoot>
                    <tr style="font-weight: bold;">
                        <td colspan="2" class="text-right">รวม:</td>
                        <td class="text-right">${total_qty.toLocaleString()}</td>
                        <td></td>
                        <td class="text-right">${total_amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    </tr>
                </tfoot>
            </table>
        </div>`;

    let d = new frappe.ui.Dialog({
        title: `🔎 ตรวจสอบรายการจาก NAV (${frm.doc.nav_ref})`,
        size: 'large',
        fields: [{ fieldtype: 'HTML', options: html_content }],
        primary_action_label: '✅ ยืนยันนำเข้าข้อมูล',
        primary_action: function () {
            import_data_to_grid(frm, data);
            d.hide();
        }
    });
    d.show();
}

function import_data_to_grid(frm, data) {
    frappe.show_alert({ message: 'กำลังนำเข้าข้อมูล...', indicator: 'blue' });
    frm.clear_table('items');

    // ดึง Item Code ทั้งหมดมา trim
    let item_codes = data.map(d => String(d.item_code).trim());

    // ใช้ Limit 1000 แก้ปัญหาข้อมูลเยอะ
    frappe.db.get_list('Item', {
        filters: { 'item_code': ['in', item_codes] },
        fields: ['item_code', 'item_name', 'stock_uom', 'description'],
        limit_page_length: 1000
    }).then(erp_items => {
        let item_map = {};
        erp_items.forEach(i => { item_map[i.item_code] = i; });
        let missing_items = [];

        data.forEach(row => {
            let child = frm.add_child('items');
            let raw_code = String(row.item_code).trim();
            let qty = parseFloat(row.qty);
            let cost = parseFloat(row.cost);
            let amount = qty * cost;

            child.item_code = raw_code;
            child.qty = qty;
            child.received_qty = qty; // PR ต้องใส่ received_qty ด้วย
            child.conversion_factor = 1; // บังคับใส่ Conversion Factor

            // ใส่ Rate/Amount ให้ครบ (Company Currency + Base)
            child.rate = cost;
            child.amount = amount;
            child.base_rate = cost;
            child.base_amount = amount;

            if (item_map[raw_code]) {
                let info = item_map[raw_code];
                child.item_name = info.item_name;
                child.description = info.description;
                child.uom = info.stock_uom;
                child.stock_uom = info.stock_uom; // ใส่ Stock UOM ด้วยกันเหนียว
            } else {
                child.description = row.description;
                child.uom = row.uom;
                child.item_name = row.description;
                missing_items.push(raw_code);
            }
        });
        frm.refresh_field('items');

        if (missing_items.length > 0) {
            frappe.msgprint({ title: 'Warning', message: `⚠️ ไม่พบ Item ในระบบ: ${missing_items.join(', ')}`, indicator: 'orange' });
        } else {
            frappe.msgprint({ title: 'Success', message: `✅ นำเข้าข้อมูลสำเร็จ ${data.length} รายการ`, indicator: 'green' });
        }
    });
}