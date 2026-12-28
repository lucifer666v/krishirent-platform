USE krishirent_db;

-- Categories
INSERT INTO equipment_categories (category_name, description) VALUES
('Tractor', 'Multi-purpose agricultural tractors (35 HP - 65 HP)'),
('Rotavator', 'Soil preparation and tillage implement'),
('Harvester', 'Combine crop harvester for wheat and paddy'),
('Thresher', 'Grain separation machine'),
('Seed Drill', 'Precision seed sowing implement');

-- Users (Password: 123456 for demo testing)
INSERT INTO users (full_name, mobile_number, password_hash, role, district, tehsil, pincode, is_verified) VALUES
('Admin KrishiRent', '9000000000', '123456', 'admin', 'Umaria', 'Bandhavgarh', '484661', TRUE),
('Ramesh Patel (Owner)', '9826011111', '123456', 'owner', 'Umaria', 'Bandhavgarh', '484661', TRUE),
('Suresh Tractors & Implements', '9826022222', '123456', 'owner', 'Shahdol', 'Sohagpur', '484001', TRUE),
('Mahesh Yadav (Farmer)', '9826033333', '123456', 'farmer', 'Umaria', 'Pali', '484551', TRUE),
('Dinesh Singh (Farmer)', '9826044444', '123456', 'farmer', 'Umaria', 'Bandhavgarh', '484661', TRUE);

-- Equipments
INSERT INTO equipments (owner_id, category_id, brand_model, hp_power, rate_per_hour, rate_per_acre, fuel_included, availability_status, village_or_ward, pincode, image_url) VALUES
(2, 1, 'John Deere 5050D', 50, 750.00, 1200.00, TRUE, 'available', 'Karkeli', '484661', 'https://placehold.co/600x400?text=John+Deere+5050D'),
(2, 2, 'Shaktimaan 6ft Rotavator', 45, 500.00, 900.00, FALSE, 'available', 'Karkeli', '484661', 'https://placehold.co/600x400?text=Rotavator+6ft'),
(3, 1, 'Mahindra 575 DI XP Plus', 47, 700.00, 1100.00, TRUE, 'available', 'Burhar Road', '484001', 'https://placehold.co/600x400?text=Mahindra+575+DI'),
(3, 3, 'Kartar 4000 Harvester', 101, 2200.00, 1800.00, TRUE, 'available', 'Sohagpur', '484001', 'https://placehold.co/600x400?text=Combine+Harvester');