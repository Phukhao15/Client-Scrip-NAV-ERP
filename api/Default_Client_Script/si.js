frappe.ui.form.on("Sales Invoice", {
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
    }
});


frappe.ui.form.on("Sales Invoice", {
    refresh: function (frm) {




        frm.add_custom_button(__('Pre Print'), function () {
            var doc_name = frm.doc.name;
            var link = 'http://172.16.200.98:88/erpportal/preprint.php?invoice_no=' + encodeURIComponent(doc_name);
            window.open(link, '_blank');
        });



    }
});