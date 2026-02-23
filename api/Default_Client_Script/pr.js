// To looking for the Currency Exchange rate from tabCurrency Exchange
// Only the "currency" field in 'Purchase Receipt' is "USD-P"
// and overwrite it into "conversion_rate" field of Purchase Receipt
// By using rate is refer to the Posting Date Changing Only

frappe.ui.form.on('Purchase Receipt', {
    posting_date: function (frm) {
        if (frm.doc.currency == "USD-P") {
            frappe.call({
                method: "erpnext.setup.utils.get_exchange_rate",
                args: {
                    from_currency: "USD-P",
                    to_currency: "THB",
                    transaction_date: frm.doc.posting_date
                },
                callback: function (r) {
                    if (r.message) {
                        frm.set_value('conversion_rate', r.message);
                        frm.refresh_field('conversion_rate');
                        console.log("New rate is" + r.message);
                    }
                }
            });
        }
    }
});
