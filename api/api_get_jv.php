<?php
// api/api_get_jv.php

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

// เชื่อมต่อ Database (ใช้ไฟล์เดิม)
require_once '../dbconnect190.inc.php'; 

$jv_no = isset($_GET['jv_no']) ? $_GET['jv_no'] : '';

if (empty($jv_no)) {
    echo json_encode(['status' => 'error', 'message' => 'กรุณาระบุเลขที่ JV (Document No.)']);
    exit;
}

try {
    // Query ดึงข้อมูล GL Entry จาก NAV
    //  Account No, Description, Debit, Credit
    $sql = "SELECT 
                [G_L Account No_] as account_code,
                [Description] as description,
                [Debit Amount] as debit,
                [Credit Amount] as credit
            FROM [ITG2016].[dbo].[IT Green Public Company Limite\$G_L Entry]
            WHERE [Document No_] = :jv_no
            ORDER BY [Entry No_] ASC"; // เรียงตามลำดับการบันทึก

    $stmt = $pdoNav->prepare($sql);
    $stmt->execute([':jv_no' => $jv_no]);
    $result = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (count($result) > 0) {
        // แปลงข้อมูลให้พร้อมส่งกลับ
        $data = [];
        foreach ($result as $row) {
            $data[] = [
                'account_code' => trim($row['account_code']), // รหัสบัญชี
                'description'  => $row['description'],        // คำอธิบาย (User Remark)
                'debit'        => (float)$row['debit'],
                'credit'       => (float)$row['credit']
            ];
        }
        echo json_encode(['status' => 'success', 'data' => $data]);
    } else {
        echo json_encode(['status' => 'error', 'message' => 'ไม่พบข้อมูลเลขที่เอกสารนี้ใน NAV']);
    }

} catch (PDOException $e) {
    echo json_encode(['status' => 'error', 'message' => 'DB Error: ' . $e->getMessage()]);
}
?>