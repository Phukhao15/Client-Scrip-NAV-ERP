<?php
// api/api_get_po.php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

require_once '../dbconnect190.inc.php'; // ใช้ไฟล์ connect เดิม

$po_no = isset($_GET['po_no']) ? $_GET['po_no'] : '';

if (empty($po_no)) {
    echo json_encode(['status' => 'error', 'message' => 'กรุณาระบุเลขที่ PO']);
    exit;
}

try {
    // Query ดึงรายการสินค้าจาก Purchase Line (Type = 2 คือ Item)
    // Document Type = 1 คือ Order (ใบสั่งซื้อ)
    $sql = "SELECT 
                [No_] as item_code,
                [Description] as description,
                CAST([Quantity] AS FLOAT) as qty,
                [Direct Unit Cost] as cost,  -- PO ใช้ Cost
                [Unit of Measure Code] as uom
            FROM [ITG2016].[dbo].[IT Green Public Company Limite\$Purchase Line]
            WHERE [Document No_] = :po_no 
              AND [Type] = 2 
              AND [Document Type] = 1 
              AND [Quantity] <> 0";

    $stmt = $pdoNav->prepare($sql);
    $stmt->execute([':po_no' => $po_no]);
    $result = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (count($result) > 0) {
        echo json_encode(['status' => 'success', 'data' => $result]);
    } else {
        echo json_encode(['status' => 'error', 'message' => 'ไม่พบข้อมูล หรือเลข PO ไม่ถูกต้อง']);
    }

} catch (PDOException $e) {
    echo json_encode(['status' => 'error', 'message' => 'DB Error: ' . $e->getMessage()]);
}
?>