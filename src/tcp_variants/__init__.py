from .base import TCPBase
from .bbrv3 import TCPBBRv3
from .cubic import TCPCubic
from .reno import TCPReno
from .tahoe import TCPTahoe

VARIANTS = {
    'tahoe': TCPTahoe,
    'reno': TCPReno,
    'cubic': TCPCubic,
    'bbrv3': TCPBBRv3,
}


def create_tcp_flow(variant: str, **kwargs) -> TCPBase:
    key = variant.lower()
    if key not in VARIANTS:
        raise ValueError(f"Unknown TCP variant '{variant}'. Expected one of {sorted(VARIANTS)}")
    return VARIANTS[key](**kwargs)


__all__ = ['TCPBase', 'TCPTahoe', 'TCPReno', 'TCPCubic', 'TCPBBRv3', 'VARIANTS', 'create_tcp_flow']
