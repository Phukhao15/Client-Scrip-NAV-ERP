<?php
// 1. ปิด Error ไม่ให้พ่นออกมาปนกับ JSON (แต่ให้ log เก็บไว้ดู)
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

// 2. เริ่มเก็บ Buffer (กันพวกช่องว่างหรือบรรทัดว่างที่เผลอติดมา)
ob_start();

// Header อนุญาตให้ ERPNext เข้าถึง
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

require_once '../dbconnect190.inc.php';

// 3. ล้าง Buffer ทิ้งให้เกลี้ยงก่อนจะเริ่มส่ง JSON จริงๆ
ob_clean();

$so_no = isset($_GET['so_no']) ? trim($_GET['so_no']) : '';
$response = [];

if (!$so_no) {
    echo json_encode(['status' => 'error', 'message' => 'ไม่ได้รับค่าเลขที่ SO (No SO Number)']);
    exit;
}

try {
    // เช็ค Connection
    if (!$pdoNav) throw new Exception("เชื่อมต่อ Database ไม่ได้");

    // Query หลัก
    $sql = "SELECT 
                sl.[No_] as item_code,
                CAST(sl.[Quantity] AS FLOAT) as qty, 
                sl.[Unit Price] as rate
            FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Header] sh
            JOIN [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Line] sl
                ON sh.[No_] = sl.[Document No_]
            WHERE sh.[No_] = :so_no 
              AND sl.[Type] = 2         -- เอาเฉพาะ Type Item
              AND sl.[Quantity] <> 0    -- เอาเฉพาะที่มีจำนวน
            ORDER BY sl.[Line No_]";
            
    $stmt = $pdoNav->prepare($sql);
    $stmt->execute([':so_no' => $so_no]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (count($rows) > 0) {
        // --- เจอข้อมูล ---
        $clean_rows = [];
        foreach($rows as $r) {
            $clean_rows[] = [
                'item_code' => trim($r['item_code']),
                'qty' => (float)$r['qty'],
                'rate' => (float)$r['rate']
            ];
        }
        $response = ['status' => 'success', 'data' => $clean_rows];

    } else {
        // --- ไม่เจอข้อมูล (เช็คให้ลึกขึ้นว่าผิดตรงไหน) ---
        
        // ลองเช็คว่ามีเลข SO นี้ในระบบไหม (โดยไม่สน Item)
        $sql_check = "SELECT COUNT(*) FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Header] WHERE [No_] = :so_no";
        $stmt_check = $pdoNav->prepare($sql_check);
        $stmt_check->execute([':so_no' => $so_no]);
        $exists = $stmt_check->fetchColumn();

        if ($exists) {
            $response = ['status' => 'error', 'message' => "เจอเลข SO: $so_no แต่ไม่มีรายการสินค้า (Type=2) หรือ Qty เป็น 0"];
        } else {
            $response = ['status' => 'error', 'message' => "ไม่พบเลข SO: $so_no ในระบบ NAV (กรุณาเช็คตัวสะกด)"];
        }
    }

} catch (Exception $e) {
    $response = ['status' => 'error', 'message' => "Server Error: " . $e->getMessage()];
}

// ส่ง JSON ออกไป
echo json_encode($response);
exit;
?>