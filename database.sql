-- Sürücüler Tablosu
CREATE TABLE drivers (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    license_level VARCHAR(5) NOT NULL,
    license_number VARCHAR(50) NOT NULL
);

-- Araçlar Tablosu
CREATE TABLE vehicles (
    id SERIAL PRIMARY KEY,
    license_plate VARCHAR(20) NOT NULL,
    brand VARCHAR(50) NOT NULL,
    model VARCHAR(50) NOT NULL,
    capacity INT NOT NULL,
    required_license_level VARCHAR(5) NOT NULL,
    status VARCHAR(20) DEFAULT 'Aktif'
);

-- Güzergahlar Tablosu
CREATE TABLE routes (
    id SERIAL PRIMARY KEY,
    route_name VARCHAR(100) NOT NULL,
    start_point VARCHAR(100) NOT NULL,
    end_point VARCHAR(100) NOT NULL,
    distance_km NUMERIC(5,2) NOT NULL,
    est_duration_min INT NOT NULL,
    status VARCHAR(20) DEFAULT 'Aktif'
);

-- Görev Atamaları Tablosu
CREATE TABLE assignments (
    id SERIAL PRIMARY KEY,
    driver_id INT REFERENCES drivers(id) ON DELETE CASCADE,
    vehicle_id INT REFERENCES vehicles(id) ON DELETE CASCADE,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    route_info VARCHAR(100) NOT NULL
);