import java.lang.reflect.*;
import java.util.*;
import java.io.*;
import net.minecraft.client.model.geom.*;
import net.minecraft.client.model.Model;
import net.minecraft.client.renderer.entity.*;
import net.minecraft.world.entity.EntityType;

public class Dump {
    static Map<ModelLayerLocation, ModelPart> baked = new LinkedHashMap<>();
    static Map<ModelPart, ModelLayerLocation> back = new IdentityHashMap<>();
    static Map<ModelLayerLocation, String> size = new HashMap<>();
    static Map<ModelLayerLocation, String> posed = new TreeMap<>(Comparator.comparing(Dump::nm));
    static String nm(ModelLayerLocation l) { return l.model().getPath() + "#" + l.layer(); }
    static Object get(Object o, String f) throws Exception { Field x = o.getClass().getDeclaredField(f); x.setAccessible(true); return x.get(o); }

    public static void main(String[] a) throws Exception {
        PrintStream real = System.out;
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        var roots = LayerDefinitions.createRoots();
        Object u; Field uf = Class.forName("sun.misc.Unsafe").getDeclaredField("theUnsafe"); uf.setAccessible(true); u = uf.get(null);
        for (var e : roots.entrySet()) {
            Object mat = get(e.getValue(), "material");
            size.put(e.getKey(), get(mat, "xTexSize") + " " + get(mat, "yTexSize"));
        }
        class Set0 extends EntityModelSet {
            Set0() { super(roots); }
            public ModelPart bakeLayer(ModelLayerLocation l) {
                ModelPart p = roots.get(l).bakeRoot(); baked.putIfAbsent(l, p); back.put(p, l); return p;
            }
        }
        Set0 set = new Set0();
        Method alloc = u.getClass().getMethod("allocateInstance", Class.class);
        Constructor<?> cc = EntityRendererProvider.Context.class.getConstructors()[0];
        Object[] args = new Object[cc.getParameterCount()];
        for (int i = 0; i < args.length; i++) {
            Class<?> t = cc.getParameterTypes()[i];
            if (t == EntityModelSet.class) args[i] = set;
            else if (!t.isInterface() && !Modifier.isAbstract(t.getModifiers())) args[i] = alloc.invoke(u, t);
        }
        var ctx = (EntityRendererProvider.Context) cc.newInstance(args);
        // every provider on its own, so one that needs more of the game does not stop the others
        var reg = new net.minecraft.core.MappedRegistry<EntityRendererProvider<?>>(null == null ? find() : null, com.mojang.serialization.Lifecycle.stable());
        EntityRenderers.bootstrap(reg); try { reg.freeze(); } catch (Throwable t) { real.println(t); }
        PrintStream log = new PrintStream("log.txt", "UTF-8");
        for (var en : reg.entrySet()) {
            String id = en.getKey().identifier().getPath();
            try {
                Object r = ((EntityRendererProvider) en.getValue()).create(ctx);
                Set<Object> seen = Collections.newSetFromMap(new IdentityHashMap<>());
                List<Object[]> models = new ArrayList<>();
                find(r, seen, models, 0);
                Object st = null; try { st = ((EntityRenderer) r).createRenderState(); } catch (Throwable t) { }
                StringBuilder sb = new StringBuilder(id + ":");
                String tex = "";
                if (r instanceof LivingEntityRenderer lr) try { tex = String.valueOf(lr.getTextureLocation((net.minecraft.client.renderer.entity.state.LivingEntityRenderState) st)); } catch (Throwable t) { tex = "?" + t.getClass().getSimpleName(); }
                for (Object[] m : models) {
                    Model mo = (Model) m[0];
                    ModelLayerLocation l = back.get(mo.root());
                    String err = "";
                    try { mo.setupAnim(st); } catch (Throwable t) { mo.root().getAllParts().forEach(ModelPart::resetPose); err = "!" + t.getClass().getSimpleName(); }
                    sb.append(' ').append(l == null ? "?" + mo.getClass().getSimpleName() : nm(l)).append(err);
                    if (l != null && (err.isEmpty() || !posed.containsKey(l))) if (!posed.containsKey(l)) posed.put(l, write(l, mo.root()));
                }
                log.println(sb + "  " + tex);
            } catch (Throwable t) { log.println(id + " FAIL " + t + " " + (t.getStackTrace().length > 0 ? t.getStackTrace()[0] : "")); }
        }
        Set<String> done = new TreeSet<>(); posed.keySet().forEach(l -> done.add(nm(l)));
        for (var l : roots.keySet()) if (!posed.containsKey(l)) posed.put(l, write(l, roots.get(l).bakeRoot()));
        try (PrintStream o = new PrintStream("layers.txt", "UTF-8")) { for (var e : posed.entrySet()) o.println("L " + nm(e.getKey()) + " " + size.get(e.getKey()) + (done.contains(nm(e.getKey())) ? " posed" : "") + "\n" + e.getValue()); }
        real.println(posed.size() + " layers, posed " + done.size());
        System.exit(0);
    }
    static net.minecraft.resources.ResourceKey find() { return net.minecraft.resources.ResourceKey.createRegistryKey(net.minecraft.resources.Identifier.withDefaultNamespace("x")); }

    static void find(Object o, Set<Object> seen, List<Object[]> out, int d) throws Exception {
        if (o == null || d > 5 || !seen.add(o)) return;
        if (o instanceof Model) { out.add(new Object[]{o}); return; }
        if (o instanceof Collection<?> c) { for (Object x : c) find(x, seen, out, d + 1); return; }
        if (o instanceof Map<?, ?> c) { for (Object x : c.values()) find(x, seen, out, d + 1); return; }
        if (o.getClass().isArray() && !o.getClass().getComponentType().isPrimitive()) { for (Object x : (Object[]) o) find(x, seen, out, d + 1); return; }
        if (o instanceof Enum || !o.getClass().getName().startsWith("net.minecraft.client")) return;
        for (Class<?> c = o.getClass(); c != null && c != Object.class; c = c.getSuperclass()) for (Field f : c.getDeclaredFields()) {
            if (Modifier.isStatic(f.getModifiers()) || f.getType().isPrimitive()) continue;
            f.setAccessible(true); find(f.get(o), seen, out, d + 1);
        }
    }
    static String f(double v) { String s = String.format(Locale.ROOT, "%.3f", v); s = s.replaceAll("0+$", "").replaceAll("\\.$", ""); return s.equals("-0") ? "0" : s; }

    /** One line per cube: its name | faces, each "x y z u v" of three corners (the fourth follows). */
    static String write(ModelLayerLocation l, ModelPart root) throws Exception {
        StringBuilder sb = new StringBuilder();
        walk(root, "", new org.joml.Matrix4f(), sb, size.get(l).split(" "));
        return sb.toString();
    }
    static void walk(ModelPart p, String name, org.joml.Matrix4f m, StringBuilder sb, String[] wh) throws Exception {
        if (!p.visible) return;
        var ps = new com.mojang.blaze3d.vertex.PoseStack(); ps.last().pose().set(m);
        p.translateAndRotate(ps);
        var t = new org.joml.Matrix4f(ps.last().pose());
        if (!p.skipDraw) for (Object o : (List<?>) get(p, "cubes")) {
            var c = (ModelPart.Cube) o;
            // the box after its turns (one corner and three edges), then its faces: four corners (bit 0 = x, 1 = y, 2 = z) and two texture corners
            float x0 = 1e9f, y0 = 1e9f, z0 = 1e9f, x1 = -1e9f, y1 = -1e9f, z1 = -1e9f;
            for (var q : c.polygons) for (var v : q.vertices()) {
                x0 = Math.min(x0, v.x()); y0 = Math.min(y0, v.y()); z0 = Math.min(z0, v.z());
                x1 = Math.max(x1, v.x()); y1 = Math.max(y1, v.y()); z1 = Math.max(z1, v.z());
            }
            if (c.polygons.length == 0) continue;
            sb.append(name.isEmpty() ? "root" : name);
            var at = t.transformPosition(x0 / 16, y0 / 16, z0 / 16, new org.joml.Vector3f()).mul(16);
            sb.append(' ').append(f(at.x)).append(' ').append(f(at.y)).append(' ').append(f(at.z));
            for (var e : new org.joml.Vector3f[]{new org.joml.Vector3f(x1 - x0, 0, 0), new org.joml.Vector3f(0, y1 - y0, 0), new org.joml.Vector3f(0, 0, z1 - z0)}) {
                t.transformDirection(e); sb.append(' ').append(f(e.x)).append(' ').append(f(e.y)).append(' ').append(f(e.z));
            }
            for (var q : c.polygons) {
                var v = q.vertices(); sb.append(' ');
                for (var w : v) sb.append((w.x() == x0 ? 0 : 1) + (w.y() == y0 ? 0 : 2) + (w.z() == z0 ? 0 : 4));
                for (int i : new int[]{0, 2}) sb.append(',').append(f(v[i].u() * Integer.parseInt(wh[0]))).append(',').append(f(v[i].v() * Integer.parseInt(wh[1])));
            }
            sb.append('\n');
        }
        for (var e : ((Map<String, ModelPart>) get(p, "children")).entrySet()) walk(e.getValue(), name.isEmpty() ? e.getKey() : name + "/" + e.getKey(), t, sb, wh);
    }
}
