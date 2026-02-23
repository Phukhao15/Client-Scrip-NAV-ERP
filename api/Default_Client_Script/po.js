// Fetch Customer's Address and Storage its Full Address

   
frappe.ui.form.on('Purchase Order', {
    partner_customer_name: function(frm) {
        if (!frm.doc.partner_customer_name) {
            frm.set_value('partner_customer_name', '');
            frm.set_value('partner_name', '');
            frm.set_value('partner_customer_address', '');
            frm.set_value('partner_customer_full_address', '');
            return;
        }
        // Fetch customer fields
        frappe.call({
            method: 'frappe.client.get',
            args: {
                doctype: 'Customer',
                name: frm.doc.partner_customer_name
            },
            callback: function(res) {
                const customer = res.message;
                frm.set_value('partner_customer_name', customer.name);
                frm.set_value('partner_name', customer.customer_name);
                frm.set_value('partner_customer_address', customer.customer_primary_address);
            }   
            
        });
        
    },

    partner_customer_address: function(frm) {
        if (frm.doc.partner_customer_address) {
            frappe.call({
                method: 'frappe.contacts.doctype.address.address.get_address_display',
                args: {
                    "address_dict": frm.doc.partner_customer_address
                },
                callback: function(r) {
                    if (r.message) {
                        frm.set_value('partner_customer_full_address', r.message);
                    }
                }
            });
        } else {
            frm.set_value('partner_customer_full_address', '');
        }
    }
});

// Fetch Endcustomer Address by copying Endcustomer 'Address Display'

cur_frm.add_fetch('endcustomer',  'address_display',  'endcustomer_address');
cur_frm.add_fetch('endcustomer',  'customer_name',  'endcustomer_name');
cur_frm.add_fetch('supplier',  'supplier_name',  'supplier_name');