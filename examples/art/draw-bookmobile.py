"""Original bookmobile illustration. Optional: python draw-bookmobile.py (Pillow)."""
from pathlib import Path
import random
from PIL import Image, ImageDraw

# Two-colour press shadows and small overprinted shapes; no fonts or assets needed.
S = 3
im = Image.new('RGB', (560*S, 560*S), '#f4dfad')
d = ImageDraw.Draw(im)
navy, blue, pale = '#173f47', '#3b817e', '#b9d5bd'
jade, teal, red, apricot = '#32786e', '#146661', '#c75137', '#efa565'
paper, sun, ink = '#faeac4', '#f8c55e', '#28474a'
def poly(col, pts): d.polygon([(round(x*S), round(y*S)) for x,y in pts],fill=col)
def box(col, x,y,X,Y): d.rectangle(tuple(round(n*S) for n in (x,y,X,Y)),fill=col)
def orb(col, x,y,X,Y): d.ellipse(tuple(round(n*S) for n in (x,y,X,Y)),fill=col)
def line(col, pts, w=2): d.line([(round(x*S), round(y*S)) for x,y in pts], fill=col,width=round(w*S),joint='curve')

# Morning sun and the rooflines around the square.
orb(sun, 346,32,469,155)
box('#d9d3a7',0,191,560,362)
poly('#b7c7ac',[(0,141),(83,141),(83,116),(121,116),(121,154),(165,154),(165,300),(0,300)])
poly('#d5c69a',[(0,157),(99,157),(99,139),(137,139),(137,164),(186,164),(186,235),(0,235)])
for x in [15,46,77,109,143]:
    for y in [174,202]: box('#e7dcaf',x,y,x+13,y+12)
poly('#96b7a5',[(396,174),(429,174),(429,140),(524,140),(524,168),(560,168),(560,310),(396,310)])
poly('#acc7ad',[(460,138),(505,115),(552,138)])
for x in [448,475,502]:
    for y in [154,183]: box('#d5d2a5',x,y,x+11,y+14)
# Plane trees: geometric leaves rather than bitmap texture or clip-art.
for x,y,r in [(-17,88,62),(28,81,43),(-2,131,56),(42,117,35),(525,177,47),(559,144,48)]:
    orb('#87a48b',x-r,y-r,x+r,y+r)
line(blue,[(16,52),(24,123),(48,177),(55,246)],7)
line(blue,[(62,96),(41,145)],5)
line('#799a87',[(545,130),(533,190),(530,255)],6)
# Overhead wire and a swallow against the sky.
line('#8e9f8e',[(0,44),(149,73),(257,83),(380,83),(490,72),(560,59)],1)
poly(navy,[(215,44),(228,50),(234,48),(249,41),(237,53),(228,55)])
poly(blue,[(264,64),(272,67),(284,61),(276,70),(271,71)])
# Sidewalk, oblique paving joints, and a raking shadow under the van.
box('#d9be88',0,347,560,560)
poly('#eed7a8',[(0,344),(560,333),(560,425),(0,450)])
poly('#f3dba9',[(0,474),(560,434),(560,560),(0,560)])
line('#c6ab81',[(0,446),(560,415)],2)
for x in [0,160,335,470]: line('#d1b789',[(x,448),(x-75,490)],1)
poly('#94a68d',[(57,354),(438,334),(544,360),(506,376),(137,397),(17,387)])
# Main chassis, running gear, back panel and cab facing right.
box(navy,63,314,474,356)
poly(jade,[(59,199),(323,193),(345,198),(347,341),(61,351),(54,342),(54,211)])
poly('#1b5a58',[(54,212),(69,213),(69,349),(57,346),(51,336)])
poly(teal,[(70,312),(337,305),(337,342),(70,350)])
poly(jade,[(332,221),(396,221),(413,230),(441,273),(469,280),(483,291),(485,326),(478,341),(331,345)])
poly('#124f50',[(410,239),(441,273),(462,280),(465,304),(431,307)])
poly(sun,[(342,232),(393,230),(402,238),(418,266),(343,266)])
poly(blue,[(348,237),(392,235),(407,260),(348,261)])
line('#a4c6b2',[(369,238),(352,254)],3)
line('#a4c6b2',[(382,237),(371,248)],2)
line(teal,[(340,225),(339,322),(399,320),(414,310)],2)
box(navy,350,273,360,277)
poly(paper,[(463,286),(477,289),(478,297),(463,296)])
box(apricot,471,306,479,310)
poly(navy,[(67,334),(447,320),(485,316),(486,330),(456,335),(72,349)])
poly('#e1b679',[(56,328),(332,317),(332,322),(56,334)])
# Wheels have a broad, paper-coloured rim.
for x,y in [(113,345),(418,332)]:
    orb(navy,x-30,y-27,x+30,y+31); orb('#517678',x-20,y-17,x+20,y+21)
    orb(paper,x-13,y-10,x+13,y+14); orb(blue,x-5,y-3,x+5,y+7)
# Open display hatch; book spines sway slightly along a raised sill.
poly(navy,[(83,227),(306,222),(307,299),(83,307)])
poly('#d3a96e',[(88,233),(301,229),(301,291),(88,299)])
rng=random.Random(44)
for base in [264,291]:
    x=92
    while x<296:
        w=rng.choice([4,5,5,6,7,8]); h=rng.randint(13,25); t=(x-92)*0.028; b=base-t
        col=rng.choice([paper,jade,navy,red,sun,apricot,'#94b9a7']); lean=rng.choice([-2,-1,0,1,2]);
        poly(col,[(x+lean,b-h),(x+w+lean,b-h),(x+w,b),(x,b)])
        if w>5: line('#dcbf91',[(x+lean+1,b-h+4),(x+w+lean-1,b-h+4)],1)
        x+=w+1
    poly(navy,[(85,base+1),(304,base-5),(304,base-2),(85,base+4)])
poly(paper,[(75,304),(312,297),(321,300),(81,311)])
poly('#af744a',[(81,311),(321,300),(320,304),(81,315)])
# Cantilevered bookshop awning, with individual alternating printed stripes.
poly(navy,[(66,203),(309,197),(333,219),(333,227),(73,236),(57,227)])
for i in range(10):
    x=67+i*24.2; X=67+(i+1)*24.2; y=201-i*0.6; Y=y-0.6; a=59+i*27.1; A=59+(i+1)*27.1; b=222-i*0.75; B=b-0.75
    poly(red if i%2==0 else paper,[(x,y),(X,Y),(A,B),(a,b)])
    poly('#ab4939' if i%2==0 else '#dec9a0',[(a,b),(A,B),(A,B+6),((a+A)/2,b+9),(a,b+7)])
# Raised roof sign with a simple open-book emblem.
poly(navy,[(120,193),(120,156),(229,154),(234,158),(234,192)])
poly(teal,[(123,190),(123,159),(229,157),(229,188)])
poly(paper,[(145,168),(161,167),(174,172),(174,183),(159,179),(145,180)])
poly(paper,[(176,172),(190,166),(205,166),(205,177),(190,177),(176,183)])
line(sun,[(150,172),(160,172),(170,175)],1.4);line(sun,[(180,175),(191,170),(200,170)],1.4)
# A shopper choosing a book, with a canvas tote under her arm.
orb(navy,231,284,253,306);orb('#bd7b50',236,288,251,305)
poly('#bd7b50',[(245,301),(248,312),(238,314),(236,302)])
poly(red,[(234,307),(244,307),(253,322),(253,348),(225,350),(227,325)])
poly(apricot,[(229,316),(236,318),(229,332),(216,324),(211,316),(214,313),(222,320)])
poly(paper,[(207,304),(215,308),(215,318),(206,315)])
poly(navy,[(227,347),(252,346),(249,375),(243,395),(236,395),(238,374),(236,360),(229,380),(223,397),(216,396)])
poly('#345455',[(217,394),(225,394),(225,401),(209,402),(210,399)])
poly('#345455',[(236,393),(243,393),(247,398),(232,399)])
line('#a97751',[(251,329),(258,344),(247,357)],2)
poly(sun,[(248,342),(263,343),(262,362),(244,360)])
# Reader on the bench in the square: a second open book repeats the roof emblem.
poly('#c3a779',[(281,479),(439,468),(506,480),(392,497),(269,493)])
poly(navy,[(340,443),(437,438),(452,443),(348,450)])
poly(blue,[(351,450),(356,449),(354,472),(347,474)])
poly(blue,[(434,444),(440,444),(445,466),(439,467)])
orb(navy,368,376,393,402); orb('#a96644',367,384,386,401)
poly('#a96644',[(379,397),(383,407),(372,410),(371,398)])
poly(navy,[(367,405),(382,403),(390,410),(406,434),(398,442),(372,436),(361,425)])
poly(blue,[(373,433),(399,436),(400,442),(376,451),(350,450),(340,469),(332,466),(340,441)])
poly(teal,[(374,438),(391,441),(382,447),(368,455),(366,474),(356,475),(354,451)])
poly(navy,[(333,464),(341,466),(340,470),(322,470),(322,467)])
poly(navy,[(356,471),(365,470),(368,476),(349,477),(348,474)])
poly(red,[(330,406),(342,407),(351,414),(350,426),(338,419),(329,418)])
poly('#d76e48',[(352,413),(361,407),(370,407),(366,417),(350,426)])
poly('#af714e',[(363,414),(368,417),(359,425),(344,421),(344,417),(357,419)])
# Low foreground leaves complete the diagonal movement through the frame.
for pts in [[(0,490),(29,442),(34,458),(18,494)],[(0,497),(50,477),(45,489)],[(0,505),(32,506),(5,516)],[(560,470),(526,425),(530,450)],[(560,463),(554,402),(545,434)],[(560,471),(530,458),(518,462)]]: poly(blue,pts)
# Restrained dry-ink dots; deterministic and compact after palette quantisation.
for _ in range(1450):
    x,y=rng.uniform(0,560),rng.uniform(0,560)
    if rng.randrange(3): d.point((round(x*S),round(y*S)),fill='#d5bf96')
    else: line('#dbca9f',[(x,y),(x+rng.uniform(.3,1.0),y-.25)],.5)
im = im.resize((560,560), Image.Resampling.LANCZOS).quantize(colors=96, dither=Image.Dither.NONE)
im.save(Path(__file__).with_name('bookmobile.png'),optimize=True)
