<?php
// api/api_get_pi.php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

require_once '../dbconnect190.inc.php'; // ไฟล์เชื่อมต่อ DB เดิม

// รับค่าเลขที่ใบแจ้งหนี้ซื้อ (เช่น PI25xx-xxxx)
$pi_no = isset($_GET['pi_no']) ? $_GET['pi_no'] : '';

if (empty($pi_no)) {
    echo json_encode(['status' => 'error', 'message' => 'กรุณาระบุเลขที่เอกสาร (Purchase Invoice No.)']);
    exit;
}

try {
    // ดึงข้อมูลจากตาราง Posted Purchase Invoice Line ใน NAV
    // [Type] = 2 คือรายการประเภท Item
    // สังเกตว่าชื่อตารางใน SQL จะเป็น Purch_ Inv_ Line (มี underscore)
    $sql = "SELECT 
                [No_] as item_code,
                CAST([Quantity] AS FLOAT) as qty,
                [Direct Unit Cost] as rate
            FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Purch_ Inv_ Line]
            WHERE [Document No_] = :pi_no 
              AND [Type] = 2 
              AND [Quantity] <> 0";

    $stmt = $pdoNav->prepare($sql);
    $stmt->execute([':pi_no' => $pi_no]);
    $result = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (count($result) > 0) {
        echo json_encode(['status' => 'success', 'data' => $result]);
    } else {
        echo json_encode(['status' => 'error', 'message' => 'ไม่พบข้อมูล หรือเลขที่เอกสาร NAV ไม่ถูกต้อง']);
    }

} catch (PDOException $e) {
    echo json_encode(['status' => 'error', 'message' => 'DB Error: ' . $e->getMessage()]);
}
?>