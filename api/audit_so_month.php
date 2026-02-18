<?php
// =================================================================
// 1. เชื่อมต่อ Database
// =================================================================
require_once '../dbconnect190.inc.php';

if (!isset($pdoNav) || !isset($pdoErp)) { 
    die("Error: ไม่พบตัวแปรเชื่อมต่อ Database ($pdoNav, $pdoErp) ในไฟล์ dbconnect190.inc.php"); 
}

$month = isset($_GET['m']) ? $_GET['m'] : date('m');
$year  = isset($_GET['y']) ? $_GET['y'] : date('Y');

$report = [];
$summary = ['total' => 0, 'pass' => 0, 'fail' => 0, 'missing_nav' => 0];

// -----------------------------------------------------------------
// ✅ ย้ายฟังก์ชันออกมาไว้นอก Loop ตรงนี้ครับ
// -----------------------------------------------------------------
function groupItems($rows) {
    $grouped = [];
    foreach($rows as $r) {
        // ใช้ (string) ดักไว้กันค่า Null
        $code = trim((string)$r['item']);
        if(!isset($grouped[$code])) {
            $grouped[$code] = ['qty'=>0, 'amt'=>0];
        }
        $grouped[$code]['qty'] += (float)$r['qty'];
        $grouped[$code]['amt'] += ((float)$r['qty'] * (float)$r['rate']);
    }
    return $grouped;
}
// -----------------------------------------------------------------

try {
    // ดึงใบสั่งขายจาก ERPNext
    $sql_erp = "SELECT name, nav_ref, grand_total
                FROM `tabSales Order` 
                WHERE MONTH(transaction_date) = :m AND YEAR(transaction_date) = :y 
                  AND docstatus = 1 AND nav_ref IS NOT NULL AND nav_ref != ''
                ORDER BY transaction_date DESC";
    $stmt = $pdoErp->prepare($sql_erp);
    $stmt->execute([':m' => $month, ':y' => $year]);
    $erp_orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $summary['total'] = count($erp_orders);

    // =================================================================
    // วนลูปตรวจสอบทีละใบ
    // =================================================================
    foreach ($erp_orders as $erp) {
        $user_ref = trim((string)$erp['nav_ref']); 
        $erp_so = $erp['name'];         
        $errors = [];

        // 1. หาเลขที่ NAV จริง (ใช้ LIKE เพื่อค้นหาแบบยืดหยุ่น)
        $sql_nav_head = "SELECT TOP 1 [No_] FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Header] WHERE [No_] LIKE :ref";
        $stmt_nav = $pdoNav->prepare($sql_nav_head);
        // ใส่ % ข้างหน้า เพื่อให้หาเจอแม้ User พิมพ์มาไม่ครบ
        $stmt_nav->execute([':ref' => '%' . $user_ref]);
        $nav_head = $stmt_nav->fetch(PDO::FETCH_ASSOC);

        if (!$nav_head) {
            $report[] = [
                'erp_so' => $erp_so, 
                'nav_so' => $user_ref, 
                'status' => 'MISSING', 
                'details' => ["❌ หาเอกสารไม่เจอใน NAV"]
            ];
            $summary['missing_nav']++;
            continue;
        }
        $real_nav_so = $nav_head['No_'];

        // 2. ดึงรายการสินค้า (Lines) มาเทียบกัน
        
        // ดึง NAV Lines
        $sql_n = "SELECT [No_] as item, [Quantity] as qty, [Unit Price] as rate 
                  FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Line] 
                  WHERE [Document No_] = :so AND [Type] = 2 AND [Quantity] <> 0";
        $stmt_l = $pdoNav->prepare($sql_n);
        $stmt_l->execute([':so' => $real_nav_so]);
        $nav_items = groupItems($stmt_l->fetchAll(PDO::FETCH_ASSOC));

        // ดึง ERP Items
        $sql_e = "SELECT item_code as item, qty, rate FROM `tabSales Order Item` WHERE parent = :so";
        $stmt_e = $pdoErp->prepare($sql_e);
        $stmt_e->execute([':so' => $erp_so]);
        $erp_items = groupItems($stmt_e->fetchAll(PDO::FETCH_ASSOC));

        // 3. เริ่มเปรียบเทียบ (Logic: เอา Item ทั้งหมดมากางรวมกัน)
        $all_codes = array_unique(array_merge(array_keys($nav_items), array_keys($erp_items)));
        
        foreach($all_codes as $code) {
            $n = isset($nav_items[$code]) ? $nav_items[$code] : ['qty'=>0, 'amt'=>0];
            $e = isset($erp_items[$code]) ? $erp_items[$code] : ['qty'=>0, 'amt'=>0];

            // เช็ค Qty (ยอมให้ต่าง 0.01)
            if (abs($n['qty'] - $e['qty']) > 0.01) {
                $errors[] = "<b>$code</b> : Qty ไม่ตรง <span class='text-muted'>(ERP: {$e['qty']} / NAV: {$n['qty']})</span>";
            }
            
            // เช็ค Amount (Rate * Qty) ยอมให้ต่าง 1 บาท
            elseif (abs($n['amt'] - $e['amt']) > 1.00) {
                // คำนวณ Rate เฉลี่ยเพื่อโชว์ให้ดูง่ายๆ
                $rate_n = ($n['qty'] > 0) ? ($n['amt']/$n['qty']) : 0;
                $rate_e = ($e['qty'] > 0) ? ($e['amt']/$e['qty']) : 0;
                
                $errors[] = "<b>$code</b> : ราคาไม่ตรง <span class='text-muted'>(ERP: @".number_format($rate_e,2)." / NAV: @".number_format($rate_n,2).")</span>";
            }
        }

        // เก็บผลลัพธ์
        if (count($errors) > 0) {
            $summary['fail']++;
            $status = 'FAIL';
        } else {
            $summary['pass']++;
            $status = 'PASS';
        }

        $report[] = [
            'erp_so' => $erp_so,
            'nav_so' => $real_nav_so,
            'status' => $status,
            'details' => $errors
        ];
    }

} catch (PDOException $e) {
    echo "<div class='alert alert-danger'>DB Error: " . $e->getMessage() . "</div>"; exit;
}
?>

<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <title>Audit Item/Qty/Rate</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;600&display=swap" rel="stylesheet">
    <style>
        body { background: #f8f9fa; font-family: 'Sarabun', sans-serif; font-size: 14px; }
        .card-stat { border: none; border-radius: 8px; color: white; padding: 15px; }
        .bg-pass { background-color: #28a745; }
        .bg-fail { background-color: #dc3545; }
        .bg-total { background-color: #6c757d; }
        .table th { background-color: #343a40; color: white; }
        .details-box { font-size: 0.95em; color: #dc3545; }
        .badge-miss { background-color: #ffc107; color: #000; }
    </style>
</head>
<body class="p-4">
    <div class="container">
        <div class="d-flex justify-content-between align-items-center mb-4">
            <h4 class="fw-bold">🛒 ตรวจสอบรายการสินค้า (Item / Qty / Rate)</h4>
            <form class="d-flex gap-2">
                <select name="m" class="form-select w-auto">
                    <?php for($i=1;$i<=12;$i++) echo "<option value='$i' ".($i==$month?'selected':'').">เดือน $i</option>"; ?>
                </select>
                <input type="number" name="y" value="<?php echo $year; ?>" class="form-control w-auto" style="width: 80px;">
                <button type="submit" class="btn btn-primary">ค้นหา</button>
            </form>
        </div>

        <div class="row mb-3 g-2 text-center">
            <div class="col-3"><div class="card-stat bg-total"><h4><?php echo $summary['total']; ?></h4><small>ทั้งหมด</small></div></div>
            <div class="col-3"><div class="card-stat bg-pass"><h4><?php echo $summary['pass']; ?></h4><small>ถูกต้อง</small></div></div>
            <div class="col-3"><div class="card-stat bg-fail"><h4><?php echo $summary['fail']; ?></h4><small>ผิดพลาด</small></div></div>
            <div class="col-3"><div class="card-stat bg-warning text-dark"><h4><?php echo $summary['missing_nav']; ?></h4><small>ไม่พบใน NAV</small></div></div>
        </div>

        <div class="card shadow-sm">
            <div class="card-body p-0">
                <table class="table table-hover mb-0">
                    <thead>
                        <tr>
                            <th width="15%">ERP No.</th>
                            <th width="20%">NAV Ref.</th>
                            <th width="10%" class="text-center">Status</th>
                            <th>รายละเอียด (เฉพาะที่ไม่ตรง)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach($report as $row): ?>
                        <?php if($row['status'] == 'PASS') continue; ?>
                        <tr>
                            <td class="fw-bold text-primary"><?php echo $row['erp_so']; ?></td>
                            <td><?php echo $row['nav_so']; ?></td>
                            <td class="text-center">
                                <?php if($row['status']=='MISSING'): ?><span class="badge badge-miss">MISSING</span>
                                <?php else: ?><span class="badge bg-danger">FAIL</span><?php endif; ?>
                            </td>
                            <td class="details-box">
                                <?php foreach($row['details'] as $err) echo "<div>• $err</div>"; ?>
                            </td>
                        </tr>
                        <?php endforeach; ?>
                        
                        <?php if($summary['fail'] == 0 && $summary['missing_nav'] == 0): ?>
                            <tr><td colspan="4" class="text-center py-5 text-success"><h5>✨ สุดยอด! ข้อมูลถูกต้องครบถ้วน</h5></td></tr>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</body>
</html>