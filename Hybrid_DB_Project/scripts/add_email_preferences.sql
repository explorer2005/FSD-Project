-- =====================================================
-- Add Email & SMS Notification Preferences
-- =====================================================
-- This script adds a table for user notification preferences
-- Run this after the main schema.sql
-- =====================================================

-- Create user_preferences table
CREATE TABLE IF NOT EXISTS user_preferences (
    preference_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    
    -- Contact information
    notification_email VARCHAR(255), -- Can be different from login email
    notification_phone VARCHAR(20),  -- Phone for SMS
    
    -- Channel preferences
    email_enabled BOOLEAN DEFAULT FALSE,
    sms_enabled BOOLEAN DEFAULT FALSE,
    push_enabled BOOLEAN DEFAULT TRUE, -- In-app always enabled by default
    
    -- Notification type preferences
    order_notifications BOOLEAN DEFAULT TRUE,
    low_stock_alerts BOOLEAN DEFAULT TRUE,
    system_alerts BOOLEAN DEFAULT TRUE,
    marketing_emails BOOLEAN DEFAULT FALSE,
    
    -- Email settings
    daily_digest BOOLEAN DEFAULT FALSE,
    weekly_summary BOOLEAN DEFAULT FALSE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_preferences_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_user_preferences_timestamp
BEFORE UPDATE ON user_preferences
FOR EACH ROW
EXECUTE FUNCTION update_user_preferences_timestamp();

-- Function to create default preferences when user registers
CREATE OR REPLACE FUNCTION create_default_user_preferences()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO user_preferences (user_id, notification_email)
    VALUES (NEW.user_id, NEW.email)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_create_default_preferences
AFTER INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION create_default_user_preferences();

-- Add comment
COMMENT ON TABLE user_preferences IS 'User notification delivery preferences and contact info';

-- =====================================================
-- Create default preferences for existing users
-- =====================================================
INSERT INTO user_preferences (user_id, notification_email, email_enabled, push_enabled)
SELECT user_id, email, false, true
FROM users
ON CONFLICT (user_id) DO NOTHING;

-- =====================================================
-- Verification Query
-- =====================================================
-- Run this to verify the table was created:
-- SELECT * FROM user_preferences;

-- =====================================================
-- END OF SCRIPT
-- =====================================================
