# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""1.56.0: a download decrypts one more save in the background (app.request_decrypt). A test that ends while one still
runs would have it finish during the next test, so each test waits for it to end."""
import sys

import pytest


@pytest.fixture(autouse=True)
def _no_save_left_decrypting():
    yield
    app = sys.modules.get('app')
    if app is not None and hasattr(app, 'decrypts_idle'):
        app.decrypts_idle(10)
