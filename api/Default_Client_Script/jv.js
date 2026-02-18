// refer_party_name         refer_party
// refer_name               refer_party_name
// party_address            refer_party_address
// full_address             refer_full_address

frappe.ui.form.on('Journal Entry', {
    refresh(frm) {
        //msgprint("Refresh");
        cur_frm.add_fetch('refer_party', 'name', 'refer_party_name');
        //  cur_frm.add_fetch('refer_party',  'name',  'refer_party_address');
        //  cur_frm.add_fetch('refer_party',  'tax_id',  'refer_tax_number');
        //  cur_frm.add_fetch('refer_party',  'payment_terms',  'payment_terms');
        //  cur_frm.add_fetch('refer_party',  'primary_address',  'refer_full_address'); 
        cur_frm.add_fetch('vendor_code', 'supplier_name', 'vendor_name');
        cur_frm.add_fetch('vendor_code', 'tax_id', 'vendor_tax_invoice_register');

        frm.add_custom_button(__('Print Cheque'), function () {  // phu edit
            var doc_name = frm.doc.name;
            var link = 'http://172.16.200.98:88/erpportal/print_cheque_journal_entry.php?journal_entry_no='
                + encodeURIComponent(doc_name);
            window.open(link, '_blank');
        });
    }
})

frappe.ui.form.on("Journal Entry", {
    user_remark(frm) {
        frm.doc.accounts?.forEach(row => {
            row.user_remark = frm.doc.user_remark;       // phu edit
        });

        frm.refresh_field("accounts");
    }
});

frappe.ui.form.on("Journal Entry", "refer_party_type", function (frm, cdt, cdn) {
    refresh_field("refer_party_type");
    cur_frm.set_value('refer_party', '');
})

frappe.ui.form.on("Journal Entry", "refer_party", function (frm, cdt, cdn) {
    let refer_party = frm.doc.refer_party;
    //msgprint("Refresh");
    cur_frm.add_fetch('refer_party', 'name', 'refer_party_name');
    if (frm.doc.refer_party_type == "Customer") {
        cur_frm.add_fetch('refer_party', 'customer_primary_address', 'refer_party_address');
        cur_frm.add_fetch('refer_party', 'tax_id', 'refer_tax_number');
        cur_frm.add_fetch('refer_party', 'primary_address', 'refer_full_address');
        cur_frm.add_fetch('refer_party', 'customer_name', 'refer_party_name');
    }
    else {
        if (frm.doc.refer_party_type == "Supplier") {
            cur_frm.add_fetch('refer_party', 'supplier_primary_address', 'refer_party_address');
            cur_frm.add_fetch('refer_party', 'tax_id', 'refer_tax_number');
            cur_frm.add_fetch('refer_party', 'primary_address', 'refer_full_address');
            cur_frm.add_fetch('refer_party', 'supplier_name', 'refer_party_name');
        }
        else {
            if (frm.doc.refer_party_type == "Stock Entry") {
                cur_frm.add_fetch('refer_party', 'total_amount', 'refer_total_amount');
                refresh_field("refer_amount")
            }
        }
    }
})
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
})

frappe.ui.form.on("Journal Entry", "update_vat", function (frm, cdt, cdn) {
    //let aaa = frm.doc.total_vat_rate * frm.doc.total_debit;
    cur_frm.set_value('total_vat', frm.doc.total_debit * frm.doc.percent_vat / 100);
})

frappe.ui.form.on("Journal Entry Account", "vendor_code", function (frm, cdt, cdn) {
    cur_frm.add_fetch('vendor_code', 'supplier_name', 'vendor_name');
    cur_frm.add_fetch('vendor_code', 'tax_id', 'vendor_tax_invoice_register');
})
