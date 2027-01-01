from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
# (a) tables for marks and jobs, name and number in the page header
d=Document()
h=d.sections[0].header.paragraphs[0]; h.text="MANPREET KAUR"; d.sections[0].header.add_paragraph("+91-98765-43210 | manpreet.kaur96@example.com"); d.sections[0].header.add_paragraph("Ward No. 7, Kharar, Distt. Mohali")
d.add_heading("Career Objective",1); d.add_paragraph("To work in a progressive organisation where I can use my skills & grow.")
d.add_heading("Work Experience",1)
t=d.add_table(rows=0,cols=4); t.style='Table Grid'
for r in [("S.No","Organisation","Designation","Duration"),("1","Green City Developers, Kharar","Accountant","Apr 2021 - Present"),("2","Bansal Steel Traders, Rajpura","Accounts Assistant","Jun 2019 - Mar 2021")]:
    c=t.add_row().cells
    for i,x in enumerate(r): c[i].text=x
d.add_heading("Educational Qualification",1)
t=d.add_table(rows=0,cols=4); t.style='Table Grid'
for r in [("Examination","Board/University","Year","Percentage"),("B.Com","Panjab University, Chandigarh","2018","68"),("12th (Commerce)","P.S.E.B.","2015","74"),("10th","P.S.E.B.","2013","81")]:
    c=t.add_row().cells
    for i,x in enumerate(r): c[i].text=x
d.add_heading("Computer Skills",1)
for x in ["Tally Prime","MS Excel","GST portal"]: d.add_paragraph(x,style='List Bullet')
d.add_heading("Personal Details",1)
t=d.add_table(rows=0,cols=2)
for r in [("Father's Name","S. Balwinder Singh"),("Date of Birth","12/08/1996"),("Languages Known","English, Hindi, Punjabi")]:
    c=t.add_row().cells; c[0].text,c[1].text=r
d.save("table.docx")
# (b) a two-column layout made with a table
d=Document()
p=d.add_paragraph(); r=p.add_run("ARSHDEEP GILL"); r.bold=True; r.font.size=Pt(24)
d.add_paragraph("Digital Marketing Executive")
t=d.add_table(rows=1,cols=2); L,R=t.rows[0].cells
L.width=Inches(2.1); R.width=Inches(4.4)
for x in ["CONTACT","arsh.gill@example.com","+91 70000 12345","Mohali, Punjab","SKILLS","SEO","Google Ads","Canva","LANGUAGES","English","Punjabi"]: L.add_paragraph(x)
for x in ["PROFILE","Digital marketer with four years in agencies.","EXPERIENCE","Digital Marketing Executive","BrightLeaf Media Pvt. Ltd., Mohali","March 2022 – Present"]: R.add_paragraph(x)
for x in ["Raised organic traffic of 6 clients by 40%","Ran Google Ads worth Rs 3 lakh a month"]: R.add_paragraph(x,style='List Bullet')
for x in ["SEO Intern","Webnauts Technologies, Chandigarh","Aug 2021 – Feb 2022"]: R.add_paragraph(x)
R.add_paragraph("Wrote 60 product pages",style='List Bullet')
for x in ["EDUCATION","B.Com, Punjabi University, Patiala, 2021, 71%"]: R.add_paragraph(x)
d.save("columns.docx")
# (c) bio-data as a table of labels
d=Document(); p=d.add_paragraph("BIO-DATA"); p.alignment=WD_ALIGN_PARAGRAPH.CENTER
t=d.add_table(rows=0,cols=2); t.style='Table Grid'
for r in [("Name","Harjit Singh"),("Father's Name","Gurdev Singh"),("Date of Birth","05-03-1985"),("Address","Village Bhabat, Zirakpur, Punjab"),("Mobile No.","7888812345"),("Post Applied For","Heavy Vehicle Driver"),("Qualification","10th Pass, PSEB, 2002"),("Licence","HMV valid till 2031"),("Languages","Punjabi, Hindi"),("Last Company","Sahara Transport, Ludhiana (2016 to 2025)")]:
    c=t.add_row().cells; c[0].text,c[1].text=r
d.save("biodata.docx")
