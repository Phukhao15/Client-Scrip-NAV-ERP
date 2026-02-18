// =================================================================
// ส่วนที่ 1: Logic เดิมของคุณ (Refer Party, Fetches, Print Cheque)
// =================================================================

frappe.ui.form.on('Journal Entry', {
    refresh(frm) {
        // --- Existing Fetches ---
        cur_frm.add_fetch('refer_party', 'name', 'refer_party_name');
        cur_frm.add_fetch('vendor_code', 'supplier_name', 'vendor_name');
        cur_frm.add_fetch('vendor_code', 'tax_id', 'vendor_tax_invoice_register');

        // --- Existing Button: Print Cheque ---
        frm.add_custom_button(__('Print Cheque'), function () {
            var doc_name = frm.doc.name;
            var link = 'http://172.16.200.98:88/erpportal/print_cheque_journal_entry.php?journal_entry_no='
                + encodeURIComponent(doc_name);
            window.open(link, '_blank');
        });

        // =================================================================
        // ส่วนที่ 2: ปุ่ม Get NAV JV (Logic ใหม่)
        // =================================================================
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__('Get NAV JV'), function () {
                get_nav_jv(frm);
            }, __("Tools"));
        }
    }
});

frappe.ui.form.on("Journal Entry", {
    user_remark(frm) {
        frm.doc.accounts?.forEach(row => {
            row.user_remark = frm.doc.user_remark;
        });
        frm.refresh_field("accounts");
    }
});

frappe.ui.form.on("Journal Entry", "refer_party_type", function (frm, cdt, cdn) {
    refresh_field("refer_party_type");
    cur_frm.set_value('refer_party', '');
});

frappe.ui.form.on("Journal Entry", "refer_party", function (frm, cdt, cdn) {
    let refer_party = frm.doc.refer_party;
    cur_frm.add_fetch('refer_party', 'name', 'refer_party_name');
    if (frm.doc.refer_party_type == "Customer") {
        cur_frm.add_fetch('refer_party', 'customer_primary_address', 'refer_party_address');
        cur_frm.add_fetch('refer_party', 'tax_id', 'refer_tax_number');
        cur_frm.add_fetch('refer_party', 'primary_address', 'refer_full_address');
        cur_frm.add_fetch('refer_party', 'customer_name', 'refer_party_name');
    }
    else if (frm.doc.refer_party_type == "Supplier") {
        cur_frm.add_fetch('refer_party', 'supplier_primary_address', 'refer_party_address');
        cur_frm.add_fetch('refer_party', 'tax_id', 'refer_tax_number');
        cur_frm.add_fetch('refer_party', 'primary_address', 'refer_full_address');
        cur_frm.add_fetch('refer_party', 'supplier_name', 'refer_party_name');
    }
    else if (frm.doc.refer_party_type == "Stock Entry") {
        cur_frm.add_fetch('refer_party', 'total_amount', 'refer_total_amount');
        refresh_field("refer_amount");
    }
});

frappe.ui.form.on("Journal Entry", {
    Xupdate_unrealized: function (frm) {
        frappe.call({
            method: 'itg.itg_utils.itg_Journal_util.update_unrealized_je_entries',
            args: {
                document_no: frm.doc.name,
                docstatus: frm.doc.docstatus
            },
            callback: function (r) { frm.reload_doc(); }
        });
    }
});

frappe.ui.form.on("Journal Entry", "update_vat", function (frm, cdt, cdn) {
    cur_frm.set_value('total_vat', frm.doc.total_debit * frm.doc.percent_vat / 100);
});

frappe.ui.form.on("Journal Entry Account", "vendor_code", function (frm, cdt, cdn) {
    cur_frm.add_fetch('vendor_code', 'supplier_name', 'vendor_name');
    cur_frm.add_fetch('vendor_code', 'tax_id', 'vendor_tax_invoice_register');
});


// =================================================================
// ส่วนที่ 3: ฟังก์ชั่นดึง NAV JV (ฉบับอัปเกรด: ค้นหาทุกซอกทุกมุม)
// =================================================================
function get_nav_jv(frm) {
    let jv_no = frm.doc.bill_no;

    if (!jv_no) {
        frappe.msgprint({ title: 'แจ้งเตือน', message: 'กรุณากรอกเลขที่เอกสาร NAV ในช่อง <b>Reference Number (Bill No)</b> ก่อนครับ', indicator: 'orange' });
        return;
    }

    frappe.show_alert({ message: '⏳ กำลังดึงข้อมูลและจับคู่บัญชี...', indicator: 'orange' });

    // 1. ดึงข้อมูลจาก PHP (NAV)
    $.ajax({
        url: "http://192.168.50.119:8888/apinaverp/api/api_get_jv.php",
        type: "GET",
        data: { jv_no: jv_no },
        dataType: "json",
        success: function (response) {

            if (response.status === 'success') {
                let nav_data = response.data;

                // 2. ดึงผังบัญชี "ทั้งหมด" ของบริษัทนี้มาเก็บไว้ในตัวแปร (โหลดทีเดียว คุ้มกว่า)
                frappe.call({
                    method: 'frappe.client.get_list',
                    args: {
                        doctype: 'Account',
                        filters: {
                            'company': frm.doc.company,
                            'is_group': 0 // เอาเฉพาะบัญชีที่ลงบันทึกได้ (ไม่ใช่โฟลเดอร์)
                        },
                        fields: ['name', 'account_number', 'account_name'],
                        limit_page_length: 5000 // ดึงมาเยอะๆ เลย กันเหนียว
                    },
                    callback: function (r) {
                        let all_accounts = r.message || [];
                        let missing_accounts = new Set(); // ใช้ Set เพื่อตัดตัวซ้ำอัตโนมัติ

                        // 3. ฟังก์ชั่นช่วยค้นหาบัญชี (หาทั้งจาก Number และ Name)
                        const findAccount = (code) => {
                            code = String(code).trim(); // แปลงเป็น String และตัดช่องว่าง

                            // รอบที่ 1: หาจากช่อง account_number เป๊ะๆ
                            let found = all_accounts.find(acc => String(acc.account_number).trim() === code);

                            // รอบที่ 2: ถ้าไม่เจอ ให้หาจากชื่อ (Name) ว่า "ขึ้นต้นด้วย" เลขนี้ไหม
                            if (!found) {
                                found = all_accounts.find(acc => acc.name.startsWith(code));
                            }

                            return found ? found.name : null;
                        };

                        // 4. เคลียร์ตารางและยัดข้อมูล
                        frm.clear_table('accounts');

                        nav_data.forEach(row => {
                            let child = frm.add_child('accounts');
                            let erp_account_name = findAccount(row.account_code);

                            if (erp_account_name) {
                                child.account = erp_account_name;
                            } else {
                                child.account = row.account_code; // หาไม่เจอ ใส่เลขเดิมไปก่อน
                                missing_accounts.add(row.account_code);
                            }

                            child.debit_in_account_currency = row.debit;
                            child.credit_in_account_currency = row.credit;
                            child.user_remark = row.description;
                        });

                        frm.refresh_field('accounts');

                        // แจ้งเตือนสรุปผล
                        if (missing_accounts.size > 0) {
                            let missing_list = Array.from(missing_accounts).join(', ');
                            frappe.msgprint({
                                title: 'ไม่พบบัญชีในระบบ',
                                message: `⚠️ ระบบหาบัญชีเหล่านี้ไม่เจอ: <b>${missing_list}</b><br>กรุณาตรวจสอบว่าใน ERPNext มีบัญชีที่ <b>Account Number</b> ตรงกัน หรือ <b>ชื่อขึ้นต้น</b> ด้วยเลขนี้หรือไม่`,
                                indicator: 'red'
                            });
                        } else {
                            frappe.show_alert({ message: `✅ ดึงข้อมูลสำเร็จ ${nav_data.length} รายการ`, indicator: 'green' });
                        }
                    }
                });

            } else {
                frappe.msgprint({ title: 'ไม่พบข้อมูล', message: response.message, indicator: 'red' });
            }
        },
        error: function (xhr) {
            frappe.msgprint({ title: 'Error', message: 'เชื่อมต่อ API ไม่ได้: ' + xhr.statusText, indicator: 'red' });
        }
    });
}