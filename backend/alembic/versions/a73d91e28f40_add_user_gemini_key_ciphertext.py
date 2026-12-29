"""Store encrypted Gemini credentials for signed-in users."""
import sqlalchemy as sa
from alembic import op

revision = "a73d91e28f40"
down_revision = "f4a6b8c0d123"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("gemini_key_ciphertext", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("users", "gemini_key_ciphertext")
