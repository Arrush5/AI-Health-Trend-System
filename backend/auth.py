import bcrypt

def get_password_hash(password: str) -> str:
    """Scrambles a plain-text password for secure storage using modern bcrypt."""
    # bcrypt requires bytes, so we encode the string first
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(pwd_bytes, salt)
    
    # Decode back to a normal string so MongoDB can save it easily
    return hashed_password.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Checks if the entered password matches the scrambled database version."""
    try:
        return bcrypt.checkpw(
            plain_password.encode('utf-8'), 
            hashed_password.encode('utf-8')
        )
    except ValueError:
        # If the hash is invalid/old, fail safely
        return False