frappe.ui.form.on('Sales Order', {
    refresh(frm) {
        // Fetch Endcustomer Address by copying Endcustomer 'Address Display'  
        cur_frm.add_fetch('endcustomer', 'address_display', 'endcustomer_address');
        cur_frm.add_fetch('endcustomer', 'customer_name', 'endcustomer_name');
    }
})
frappe.ui.form.on('Sales Order', 'transaction_date', function (frm) {
    frm.set_value("delivery_date", frm.doc.transaction_date);
    frm.refresh();
});