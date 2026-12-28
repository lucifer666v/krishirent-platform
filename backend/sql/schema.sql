CREATE DATABASE IF NOT EXISTS krishirent_db;
USE krishirent_db;

-- 1. Users Table (Farmers, Partners/Owners, Admin)
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    mobile_number VARCHAR(15) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('farmer', 'owner', 'admin') NOT NULL DEFAULT 'farmer',
    district VARCHAR(80) NOT NULL,
    tehsil VARCHAR(80),
    pincode VARCHAR(10) NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Equipment Categories
CREATE TABLE equipment_categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255)
);

-- 3. Equipments Table (Tractors, Rotavators, Harvesters, etc.)
CREATE TABLE equipments (
    equipment_id INT AUTO_INCREMENT PRIMARY KEY,
    owner_id INT NOT NULL,
    category_id INT NOT NULL,
    brand_model VARCHAR(100) NOT NULL,
    hp_power INT NOT NULL,
    rate_per_hour DECIMAL(10, 2) NOT NULL,
    rate_per_acre DECIMAL(10, 2) NOT NULL,
    fuel_included BOOLEAN DEFAULT FALSE,
    availability_status ENUM('available', 'booked', 'offline') DEFAULT 'available',
    village_or_ward VARCHAR(100),
    pincode VARCHAR(10) NOT NULL,
    image_url VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES equipment_categories(category_id)
);

-- 4. Bookings Table (With Slot Details & 4-Digit Start OTP)
CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    equipment_id INT NOT NULL,
    farmer_id INT NOT NULL,
    booking_date DATE NOT NULL,
    start_time TIME NOT NULL,
    billing_type ENUM('hourly', 'acre') NOT NULL,
    duration_or_acres DECIMAL(6, 2) NOT NULL,
    estimated_amount DECIMAL(10, 2) NOT NULL,
    start_otp VARCHAR(6) NOT NULL,
    booking_status ENUM('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'rejected') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (equipment_id) REFERENCES equipments(equipment_id),
    FOREIGN KEY (farmer_id) REFERENCES users(user_id)
);

-- 5. Invoices Table
CREATE TABLE invoices (
    invoice_id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL UNIQUE,
    final_amount DECIMAL(10, 2) NOT NULL,
    payment_mode ENUM('cash_on_delivery', 'upi') DEFAULT 'cash_on_delivery',
    payment_status ENUM('pending', 'paid') DEFAULT 'pending',
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id)
);

-- 6. New Tractor / Dealership Inquiries
CREATE TABLE dealership_inquiries (
    inquiry_id INT AUTO_INCREMENT PRIMARY KEY,
    farmer_id INT NULL,
    farmer_name VARCHAR(100) NOT NULL,
    mobile_number VARCHAR(15) NOT NULL,
    preferred_brand VARCHAR(80) NOT NULL,
    hp_requirement VARCHAR(30),
    district VARCHAR(80) NOT NULL,
    inquiry_status ENUM('new', 'contacted', 'closed') DEFAULT 'new',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 7. Reviews Table
CREATE TABLE reviews (
    review_id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL UNIQUE,
    farmer_id INT NOT NULL,
    equipment_id INT NOT NULL,
    rating INT CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id),
    FOREIGN KEY (farmer_id) REFERENCES users(user_id),
    FOREIGN KEY (equipment_id) REFERENCES equipments(equipment_id)
);