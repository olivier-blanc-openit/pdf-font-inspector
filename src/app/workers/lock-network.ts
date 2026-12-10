// Side-effect module: the worker imports it first, before the PDF library.
import { lockDownNetwork } from './network-lockdown';

lockDownNetwork();
