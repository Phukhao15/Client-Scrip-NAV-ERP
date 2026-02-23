<?php
// api/api_get_si.php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

require_once '../dbconnect190.inc.php'; // ไฟล์เชื่อมต่อ DB เดิม

// รับค่าเลขที่ใบแจ้งหนี้ (เช่น INV25xx-xxxx)
$si_no = isset($_GET['si_no']) ? $_GET['si_no'] : '';

if (empty($si_no)) {
    echo json_encode(['status' => 'error', 'message' => 'กรุณาระบุเลขที่เอกสาร (Sales Invoice No.)']);
    exit;
}

try {
    // ดึงข้อมูลจากตาราง Posted Sales Invoice Line ใน NAV
    // [Type] = 2 คือรายการประเภท Item
    $sql = "SELECT 
                [No_] as item_code,
                CAST([Quantity] AS FLOAT) as qty,
                [Unit Price] as rate
            FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Sales Invoice Line]
            WHERE [Document No_] = :si_no 
              AND [Type] = 2 
              AND [Quantity] <> 0";

    $stmt = $pdoNav->prepare($sql);
    $stmt->execute([':si_no' => $si_no]);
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