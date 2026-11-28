"""
Alias command for seed_demo to ensure backwards and forwards compatibility
with deployment automation scripts.
"""
from hospital.management.commands.seed_demo import Command

__all__ = ['Command']
