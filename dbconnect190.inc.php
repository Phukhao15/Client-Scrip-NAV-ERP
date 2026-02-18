<?php
/**
 * dbconnect190.inc.php
 * ----------------------------
 * ไฟล์เชื่อมต่อฐานข้อมูลสำหรับ PHP 190
 * ----------------------------
 */

// ตั้งค่าพื้นฐาน
ini_set('default_charset', 'UTF-8');
mb_internal_encoding('UTF-8');
ini_set('display_errors', 1); // เปิด Error ชั่วคราวเพื่อ debug
error_reporting(E_ALL);

ini_set('max_execution_time', 300);
date_default_timezone_set('Asia/Bangkok');

// ตัวแปร Global connection
$pdoNav = null;
$pdoErp = null;

// ---------------------------------------------
// 1. เชื่อมต่อ NAV (SQL Server)
// ---------------------------------------------
$NAV_SERVER   = "192.168.50.213,53017";
$NAV_DB       = "ITG2016";
$NAV_USER     = "dbreader";
$NAV_PASS     = "ouj8nvisylzjko@ITG"; 

try {
    $pdoNav = new PDO(
        "sqlsrv:Server=$NAV_SERVER;Database=$NAV_DB;TrustServerCertificate=yes;Encrypt=no;LoginTimeout=5",
        $NAV_USER,
        $NAV_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
} catch (PDOException $e) {
    die("<div style='background:red;color:white;padding:10px;'><h3>❌ NAV Connection Failed:</h3>" . $e->getMessage() . "</div>");
}

// ---------------------------------------------
// 2. เชื่อมต่อ ERPNext (MariaDB/MySQL)
// ---------------------------------------------
// ข้อสังเกต: IP 172.16.200.190 ต้องแน่ใจว่าเครื่อง Web Server (ที่รันไฟล์นี้) มองเห็น IP นี้
$ERP_SERVER = "172.16.200.190"; 
$ERP_PORT   = "3306";
$ERP_DB     = "_1bd3e0294da19198";
$ERP_USER   = "erpnext";
$ERP_PASS   = "nui1998"; 

try {
    $pdoErp = new PDO(
        "mysql:host=$ERP_SERVER;port=$ERP_PORT;dbname=$ERP_DB;charset=utf8mb4;connect_timeout=5",
        $ERP_USER,
        $ERP_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    // แก้ไข: ต้องใช้ die() เพื่อหยุดการทำงานและแสดง Error ทันที ไม่อย่างนั้นไปพังหน้าอื่น
    die("<div style='background:orange;color:black;padding:10px;'><h3>⚠️ ERPNext Connection Failed:</h3>" . $e->getMessage() . "<br>Check IP: $ERP_SERVER / User: $ERP_USER</div>");
}

// ... (ต่อจาก code เดิมของ ERP 190)

// ---------------------------------------------
// 🔌 ERPNext 2 (Target: 197 - New System)
// ---------------------------------------------
$ERP2_SERVER = "172.16.200.197"; // <--- แก้ IP เป็น 197 ตามโจทย์
$ERP2_PORT   = "3306";
$ERP2_DB     = "_1bd3e0294da19198"; // <--- !!! ใส่ชื่อ Database ของเครื่อง 197 (ดูใน site_config.json)
$ERP2_USER   = "erpnext";       // <--- User DB
$ERP2_PASS   = "nui1998";   // <--- !!! ใส่รหัสผ่าน DB ของเครื่อง 197

try {
    $pdoErp2 = new PDO(
        "mysql:host=$ERP2_SERVER;port=$ERP2_PORT;dbname=$ERP2_DB;charset=utf8mb4",
        $ERP2_USER,
        $ERP2_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    echo "<p style='color:red'>⚠️ เชื่อมต่อ ERP 197 ไม่ได้: " . htmlspecialchars($e->getMessage()) . "</p>";
    $pdoErp2 = null; // กัน Error เวลาเรียกใช้
}

// ---------------------------------------------
// 3. CONFIG เพิ่มเติม
// ---------------------------------------------
$NAV_SCHEMA  = 'dbo';
$NAV_COMPANY = 'IT Green Public Company Limite';

// Helper Function
if (!function_exists('esc')) {
    function esc($s){ return htmlspecialchars((string)$s, ENT_QUOTES|ENT_SUBSTITUTE, 'UTF-8'); }
}
?>