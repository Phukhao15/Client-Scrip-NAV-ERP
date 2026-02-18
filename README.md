# APINavERP (API Connection for ERPNext & Microsoft Dynamics NAV)

โปรเจคนี้จัดทำขึ้นเพื่อเชื่อมต่อและดึงข้อมูลระหว่าง **ERPNext** (MySQL/MariaDB) และ **Microsoft Dynamics NAV** (SQL Server) ผ่าน **PHP API** โดยมีจุดประสงค์หลักเพื่อดึงข้อมูลเอกสารต่างๆ เช่น **Sales Order (SO)**, **Purchase Order (PO)** และ **Journal Voucher (JV)** จาก NAV มาใช้งานใน ERPNext ได้อย่างสะดวก

## โครงสร้างโปรเจค (Project Structure)

- **`dbconnect190.inc.php`**: ไฟล์หลักสำหรับจัดการ **Database Connection** ทั้งหมด โดยจะเชื่อมต่อไปยัง:
  - **NAV Server** (SQL Server): ดึงข้อมูลต้นทาง
  - **ERP190** (MySQL): ฐานข้อมูล ERPNext ตัวปัจจุบัน
  - **ERP197** (MySQL): ฐานข้อมูล ERPNext ตัวใหม่ (Target System)
- **`api/`**: โฟลเดอร์เก็บไฟล์ **API Endpoint** ที่เขียนด้วย PHP สำหรับรับส่งข้อมูลในรูปแบบ **JSON**
  - `api_get_so.php`: ดึงข้อมูล **Sales Order** จาก NAV
  - `api_get_po.php`: ดึงข้อมูล **Purchase Order**
  - `api_get_jv.php`: ดึงข้อมูล **Journal Voucher**
  - `audit_so_month.php`: สคริปต์สำหรับตรวจสอบยอดขายรายเดือน (Audit)
- **`api/ClientScript/`** และ **`api/default cliensript/`**: เก็บไฟล์ **JavaScript** (`.js`) สำหรับนำไปแปะใน **Client Script** ของ ERPNext เพื่อเรียกใช้ API เหล่านี้จากหน้าบ้าน (Frontend)

## ความต้องการของระบบ (Requirements)

1. **Web Server** ที่รองรับ **PHP** (เช่น Apache หรือ Nginx)
2. **PHP Extensions** ที่จำเป็น:
   - `pdo_sqlsrv` และ `sqlsrv` (สำหรับเชื่อมต่อ Microsoft SQL Server)
   - `pdo_mysql` (สำหรับเชื่อมต่อ MySQL/MariaDB)
   - `mbstring` (จัดการภาษาไทยและการเข้ารหัส UTF-8)
3. **Network Configurations**:
   - เครื่อง Server ที่รันไฟล์ API นี้ต้องสามารถมองเห็นและเชื่อมต่อ Port Database ของทั้ง NAV และ ERPNext ได้

## การติดตั้งและการตั้งค่า (Installation & Configuration)

### 1. ตั้งค่าการเชื่อมต่อฐานข้อมูล (Database Configuration)
เปิดไฟล์ `dbconnect190.inc.php` และแก้ไขค่า **Configuration** ให้ถูกต้องตาม Environment ของคุณ:

```php
// ส่วนเชื่อมต่อ NAV (SQL Server)
$NAV_SERVER   = "192.168.x.x,Port";
$NAV_USER     = "your_username";
$NAV_PASS     = "your_password";

// ส่วนเชื่อมต่อ ERPNext (MySQL)
$ERP_SERVER = "172.16.x.x";
$ERP_USER   = "erpnext_user";
$ERP_PASS   = "erpnext_password";
```

> **Note:** ตรวจสอบให้แน่ใจว่า **User/Password** และ **IP Address** ถูกต้อง และ **Firewall** อนุญาตให้มีการเชื่อมต่อ

### 2. การใช้งาน API (API Usage)
ไฟล์ API ในโฟลเดอร์ `api/` จะรับค่า parameters ผ่าน **GET Request** และคืนค่ากลับมาเป็น **JSON**

**ตัวอย่างการเรียกใช้ (Example Request for Sales Order):**
`GET /api/api_get_so.php?so_no=SO123456`

**ตัวอย่าง Response (JSON):**
```json
{
    "status": "success",
    "data": [
        {
            "item_code": "ITEM-001",
            "qty": 10,
            "rate": 500
        }
    ]
}
```

### 3. การติดตั้ง Client Script (Client Script Setup)
นำโค้ดจากไฟล์ `.js` ในโฟลเดอร์ `api/ClientScript/` ไปสร้าง **Client Script** ในระบบ **ERPNext**:
1. ไปที่ **Custom Script** หรือ **Client Script** ใน ERPNext
2. เลือก **DocType** ที่ต้องการ (เช่น Sales Order)
3. วางโค้ด JavaScript ลงไป
4. แก้ไข URL ในสคริปต์ให้ชี้มาที่ไฟล์ PHP API ของคุณ

## การแก้ปัญหาเบื้องต้น (Troubleshooting)

- **Connection Error**: ตรวจสอบไฟล์ `dbconnect190.inc.php` ว่าค่า IP, User, Password ถูกต้อง และลอง Ping Server ดูก่อน
- **Missing Driver**: หากขึ้น Error เกี่ยวกับ `PDOException` ให้เช็คว่าลง Driver SQL Server สำหรับ PHP ครบถ้วนแล้ว
- **CORS Error**: หากเรียก API จาก Browser แล้วติด Cross-Origin ให้ตรวจสอบ Header ในไฟล์ PHP ว่ามีการตั้งค่า `Access-Control-Allow-Origin: *` แล้วหรือไม่

---
*Created by Antigravity*
