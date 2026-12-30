package com.fasix.interiors;

import static org.junit.Assert.*;
import org.junit.Test;

public class SiteAddressTest {
    @Test public void tidiesAddresses() {
        assertEquals("https://example.com", SiteAddress.clean("  Example.com/admin "));
        assertEquals("https://example.com", SiteAddress.clean("https://example.com:443/x?y=1"));
        assertEquals("https://example.com:8443", SiteAddress.clean("https://example.com:8443"));
        assertEquals("http://192.168.1.20:3000", SiteAddress.clean("192.168.1.20:3000"));
        assertEquals("http://localhost:3000", SiteAddress.clean("localhost:3000"));
    }
    @Test public void refusesUnsafeOrBrokenAddresses() {
        for (String s : new String[] {null, "", "hello", "http://example.com", "http://172.32.0.1", "http://192.168.1.999", "http://10.evil.com", "ftp://example.com", "javascript:alert(1)", "https://user@example.com", "https://a b.com"})
            assertNull(s, SiteAddress.clean(s));
    }
    @Test public void knowsItsOwnPages() {
        assertTrue(SiteAddress.sameSite("https://example.com", "https://example.com/admin/enquiries.csv?x=1"));
        for (String s : new String[] {"https://example.com.evil.com/", "http://example.com/", "https://example.com:8443/", "https://example.com@evil.com/", "tel:+254700000555", "not a url"})
            assertFalse(s, SiteAddress.sameSite("https://example.com", s));
    }
}
