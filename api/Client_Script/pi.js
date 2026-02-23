frappe.ui.form.on('Purchase Invoice', {
    refresh: function (frm) {
        frm.add_custom_button(__('Compare NAV-ERP'), function () {
            compare_nav_pi(frm);
        }, __("Tools"));
    }
});

function compare_nav_pi(frm) {
    let pi_no = frm.doc.nav_ref;

    if (!pi_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'กรุณากรอกเลขที่เอกสาร NAV ในช่อง <b>NAV Ref</b> ก่อนครับ', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังค้นหาข้อมูลแบบยืดหยุ่น...', indicator: 'orange' });

    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_pi.php",
        type: "GET",
        data: { pi_no: pi_no },
        dataType: "json",
        success: function (response) {
            if (response.status === 'success') {
                render_comparison_table(response.data, frm.doc.items, response.real_doc_no, pi_no);
            } else {
                frappe.msgprint({ title: 'ไม่พบข้อมูล', message: response.message, indicator: 'red' });
            }
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Error', message: 'เชื่อมต่อ API ไม่ได้', indicator: 'red' });
        }
    });
}

function render_comparison_table(nav_data, erp_items, real_doc_no, user_input) {

    let group_data = (items, is_nav) => {
        let map = {};
        items.forEach(i => {
            let code = String((is_nav ? i.item_code : i.item_code) || "").trim();
            let qty = parseFloat(is_nav ? i.qty : i.qty) || 0;
            let rate = parseFloat(is_nav ? i.rate : i.rate) || 0;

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
            status = '<span class="text-danger">❌ Item นี้ยังไม่ได้ใส่ใน ERP</span>'; row_class = 'bg-danger-light'; has_error = true;
        } else if (n.qty === 0 && e.qty > 0) {
            status = '<span class="text-danger">⚠️  Item นี้ ไม่มีใน NAV ใบนี้</span>'; row_class = 'bg-danger-light'; has_error = true;
        } else if (qty_diff) {
            status = '<span class="text-danger">❗ Qty ไม่ตรง</span>'; row_class = 'text-danger font-weight-bold'; has_error = true;
        } else if (rate_diff) {
            status = '<span class="text-warning">💰 ราคาไม่ตรง</span>'; row_class = 'text-warning font-weight-bold'; has_error = true;
        } else {
            status = '<span class="text-success">✅ ถูกต้อง</span>';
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

    let doc_title_html = real_doc_no !== user_input
        ? `(พิมพ์: <span style="text-decoration: line-through; color: #999;">${user_input}</span> ➡️ เจอจริง: <b class="text-primary">${real_doc_no}</b>)`
        : `(<b>${real_doc_no}</b>)`;

    let title_status = has_error ? '⚠️ พบความแตกต่าง' : '✅ ข้อมูลตรงกันสมบูรณ์';

    let d = new frappe.ui.Dialog({
        title: `⚖️ ${title_status} <br><small>${doc_title_html}</small>`,
        size: 'large',
        fields: [{
            fieldtype: 'HTML',
            options: `
                <table class="table table-bordered table-sm" style="font-size: 13px;">
                    <thead class="thead-dark">
                        <tr>
                            <th rowspan="2" width="5%">#</th>
                            <th rowspan="2" width="25%">Item Code</th>
                            <th colspan="2" class="text-center bg-info text-white">NAV (ต้นฉบับ)</th>
                            <th colspan="2" class="text-center bg-primary text-white">ERPNext (ปัจจุบัน)</th>
                            <th rowspan="2" width="15%" class="text-center">ผลลัพธ์</th>
                        </tr>
                        <tr>
                            <th class="text-right">Qty</th>
                            <th class="text-right" style="border-right: 2px solid #ddd;">Rate</th>
                            <th class="text-right">Qty</th>
                            <th class="text-right">Rate</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            `
        }],
        primary_action_label: 'ปิดหน้าต่าง',
        primary_action: function () { d.hide(); }
    });

    d.show();
}