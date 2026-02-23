frappe.ui.form.on("Sales Invoice", {
    // รวม event ทั้งหมดไว้ที่เดียวกัน
    validatex: function (frm) {
        // Get the customer address
        var address_dict = {};
        if (frm.doc.customer_address) {
            address_dict = locals["Address"][frm.doc.customer_address];
        } else if (frm.doc.customer) {
            var customer = locals["Customer"][frm.doc.customer];
            if (customer.default_address) {
                address_dict = locals["Address"][customer.default_address];
            }
        }

        // Format the address display
        var formatted_address = erpnext.accounts.utils.get_address_display(address_dict, "Customer");

        // Update the address_display field
        frm.set_value("address_display", formatted_address);
    },

    refresh: function (frm) {

        frm.add_custom_button(__('Pre Print'), function () {
            var doc_name = frm.doc.name;
            var link = 'http://172.16.200.98:88/erpportal/preprint.php?invoice_no=' + encodeURIComponent(doc_name);
            window.open(link, '_blank');
        });

        // สร้างปุ่ม Compare NAV-ERP
        frm.add_custom_button(__('Compare NAV-ERP'), function () {
            compare_nav_si(frm);
        }, __("Tools"));
    }
});

// ============================================================
// ฟังก์ชั่นเปรียบเทียบข้อมูล (Compare)
// ============================================================
function compare_nav_si(frm) {
    // ดึงเลขที่เอกสาร NAV จากช่อง nav_ref
    let si_no = frm.doc.nav_ref;

    if (!si_no) {
        frappe.msgprint({
            title: 'แจ้งเตือน',
            message: 'กรุณากรอกเลขที่เอกสาร NAV ในช่อง <b>NAV Ref</b> ก่อนครับ',
            indicator: 'orange'
        });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังดึงข้อมูลจาก NAV มาเปรียบเทียบ...', indicator: 'orange' });

    // เรียก API
    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_si.php",
        type: "GET",
        data: { si_no: si_no },
        dataType: "json",
        success: function (response) {
            if (response.status === 'success') {
                // ส่งข้อมูล NAV และข้อมูลตารางปัจจุบัน ไปสร้างหน้าจอเปรียบเทียบ
                render_comparison_table(response.data, frm.doc.items);
            } else {
                frappe.msgprint({ title: 'ไม่พบข้อมูล', message: response.message, indicator: 'red' });
            }
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Error', message: 'เชื่อมต่อ API ไม่ได้: ' + xhr.statusText, indicator: 'red' });
        }
    });
}

function render_comparison_table(nav_data, erp_items) {

    // 1. ฟังก์ชั่นช่วยจัดกลุ่มข้อมูลตาม Item Code (เผื่อมีสินค้าซ้ำบรรทัด)
    let group_data = (items, is_nav) => {
        let map = {};
        items.forEach(i => {
            let code = (is_nav ? i.item_code : i.item_code) || "";
            code = String(code).trim();

            let qty = parseFloat(is_nav ? i.qty : i.qty) || 0;
            let rate = parseFloat(is_nav ? i.rate : i.rate) || 0; // ราคาขาย

            if (!map[code]) map[code] = { qty: 0, rate: 0 };
            map[code].qty += qty;
            map[code].rate = rate;
        });
        return map;
    };

    let nav_map = group_data(nav_data, true);
    let erp_map = group_data(erp_items, false);

    // 2. รวบรวม Item Code ทั้งหมดจากทั้ง 2 ฝั่ง
    let all_items = new Set([...Object.keys(nav_map), ...Object.keys(erp_map)]);

    let rows = '';
    let has_error = false;

    // 3. วนลูปเปรียบเทียบทีละ Item
    Array.from(all_items).sort().forEach((code, index) => {
        let n = nav_map[code] || { qty: 0, rate: 0 }; // ข้อมูลจาก NAV
        let e = erp_map[code] || { qty: 0, rate: 0 }; // ข้อมูลจาก ERPNext

        let status = '';
        let row_class = '';

        let qty_diff = Math.abs(n.qty - e.qty) > 0.001;
        let rate_diff = Math.abs(n.rate - e.rate) > 0.01;

        if (n.qty > 0 && e.qty === 0) {
            // แก้ไข tag <span> ที่ปิดผิด
            status = '<span class="text-danger">❌ Item นี้ยังไม่ได้ใส่ใน ERP</span>';
            row_class = 'bg-danger-light font-weight-bold';
            has_error = true;
        } else if (n.qty === 0 && e.qty > 0) {
            // แก้ไข class อัญประกาศและ tag <span> ที่ซ้อนผิด
            status = '<span class="text-danger">⚠️ Item นี้ ไม่มีใน NAV ใบนี้</span>';
            row_class = 'bg-warning-light ';
            has_error = true;
        } else if (qty_diff) {
            status = '<span class="text-danger">❗ Qty ไม่ตรง</span>';
            row_class = 'text-danger font-weight-bold';
            has_error = true;
        } else if (rate_diff) {
            status = '<span class="text-warning">💰 ราคาไม่ตรง</span>';
            row_class = 'text-warning font-weight-bold';
            has_error = true;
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

    // 4. แสดงผลเป็น Dialog Popup
    let title_status = has_error ? '⚠️ พบความแตกต่าง' : '✅ ข้อมูลตรงกันสมบูรณ์';

    let d = new frappe.ui.Dialog({
        title: `⚖️ ผลการเปรียบเทียบ Sales Invoice: ${title_status}`,
        size: 'large',
        fields: [{
            fieldtype: 'HTML',
            options: `
                <table class="table table-bordered table-sm" style="font-size: 13px;">
                    <thead class="thead-dark">
                        <tr>
                            <th rowspan="2" width="5%" class="text-center align-middle">#</th>
                            <th rowspan="2" width="25%" class="text-center align-middle">Item Code</th>
                            <th colspan="2" class="text-center bg-info text-white">NAV (ต้นฉบับ)</th>
                            <th colspan="2" class="text-center bg-primary text-white">ERPNext (ปัจจุบัน)</th>
                            <th rowspan="2" width="15%" class="text-center align-middle">ผลลัพธ์</th>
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