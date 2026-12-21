/**
 * CRC-32 as gzip's trailer holds it (RFC 1952 §8, reflected polynomial 0xEDB88320): core's one implementation (`core/bytes`),
 * checked here because fflate's gunzip on the devices doesn't verify the trailer.
 */
export { crc32 } from "@studium-autopilot/core";
