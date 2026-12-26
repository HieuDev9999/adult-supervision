Here is the fix. I also added a small helper file.

```diff
--- a/src/price.js
+++ b/src/price.js
@@ -40,6 +40,7 @@
 export function price(item, user) {
   const base = item.price * item.qty;
   if (user.member) {
+    log('member price', item.id);
     return base * 0.9;
   }
--- /dev/null
+++ b/src/log.js
@@ -0,0 +1 @@
+export const log = (...args) => console.log(...args);
```

Let me know if you need anything else!
