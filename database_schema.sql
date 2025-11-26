-- Database Schema for PrFormulario
-- Generated based on application logic

CREATE DATABASE IF NOT EXISTS sistema_escolar;
USE sistema_escolar;

-- ==========================================
-- Table: alumnos
-- ==========================================
CREATE TABLE IF NOT EXISTS alumnos (
    registro INT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    apaterno VARCHAR(100),
    amaterno VARCHAR(100),
    grupo VARCHAR(50)
);

-- ==========================================
-- Table: materias
-- ==========================================
CREATE TABLE IF NOT EXISTS materias (
    id_materia INT AUTO_INCREMENT PRIMARY KEY,
    materia VARCHAR(100) NOT NULL,
    profesor VARCHAR(100),
    noAlumnos INT DEFAULT 0
);

-- ==========================================
-- Table: notas
-- ==========================================
CREATE TABLE IF NOT EXISTS notas (
    id_notas INT AUTO_INCREMENT PRIMARY KEY,
    registro INT,
    id_materia INT,
    nota DECIMAL(5,2),
    FOREIGN KEY (registro) REFERENCES alumnos(registro) ON DELETE CASCADE,
    FOREIGN KEY (id_materia) REFERENCES materias(id_materia) ON DELETE CASCADE
);

-- ==========================================
-- Table: configuracion
-- ==========================================
CREATE TABLE IF NOT EXISTS configuracion (
    clave VARCHAR(50) PRIMARY KEY,
    valor VARCHAR(255)
);

-- ==========================================
-- SAMPLE DATA
-- ==========================================

-- Alumnos
INSERT INTO alumnos (registro, nombre, apaterno, amaterno, grupo) VALUES
(111001, 'Juan', 'Perez', 'Lopez', '5A'),
(111002, 'Maria', 'Gomez', 'Sanchez', '5A'),
(111003, 'Carlos', 'Hernandez', 'Diaz', '5B'),
(111004, 'Ana', 'Martinez', 'Ruiz', '5B'),
(111005, 'Luis', 'Rodriguez', 'Torres', '5A');

-- Materias
INSERT INTO materias (materia, profesor, noAlumnos) VALUES
('Matematicas I', 'Prof. Alberto Einstein', 0),
('Historia de Mexico', 'Prof. Frida Kahlo', 0),
('Programacion Web', 'Prof. Alan Turing', 0),
('Fisica II', 'Prof. Isaac Newton', 0);

-- Notas (Calificaciones)
-- Juan (111001) - 5A
INSERT INTO notas (registro, id_materia, nota) VALUES
(111001, 1, 85), -- Matematicas
(111001, 3, 90); -- Programacion

-- Maria (111002) - 5A
INSERT INTO notas (registro, id_materia, nota) VALUES
(111002, 1, 95),
(111002, 3, 100);

-- Carlos (111003) - 5B
INSERT INTO notas (registro, id_materia, nota) VALUES
(111003, 2, 70), -- Historia
(111003, 4, 65); -- Fisica (Reprobado si < 70)

-- Configuracion Default
INSERT INTO configuracion (clave, valor) VALUES ('min_aprobatoria', '70');
