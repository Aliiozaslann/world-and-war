CREATE TABLE IF NOT EXISTS countries (
    id VARCHAR(64) PRIMARY KEY,
    rank INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    flag_code VARCHAR(16),
    active_personnel INTEGER NOT NULL,
    land_forces JSONB,
    air_forces JSONB,
    naval_forces JSONB,
    air_defense JSONB
);

CREATE TABLE IF NOT EXISTS weapon_specs (
    model_name VARCHAR(150) PRIMARY KEY,
    model_3d_url TEXT,
    image_url TEXT,
    category VARCHAR(255),
    origin VARCHAR(255),
    speed VARCHAR(255),
    range VARCHAR(255),
    armament TEXT,
    description TEXT
);
