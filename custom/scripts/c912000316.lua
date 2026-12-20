--Alia Terra - Eldritch Grimnath
Duel.LoadScript("acesoul.lua")
local s,id=GetID()
function s.initial_effect(c)
	c:EnableReviveLimit()
	--1 "Alia Terra" monster + 1 Zombie monster
	Link.AddProcedure(c,s.matfilter,2,2,s.lcheck)
	--If Link Summoned: Special Summon 1 of your banished Zombie monsters
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_CARD_TARGET)
	e1:SetCode(EVENT_SPSUMMON_SUCCESS)
	e1:SetCondition(function(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_LINK) end)
	e1:SetTarget(s.sptg)
	e1:SetOperation(s.spop)
	c:RegisterEffect(e1)
	--Once per turn (Quick Effect): fuse the Zombie Fusion Monster this card points to with 1 monster in your GY
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON+CATEGORY_REMOVE)
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_FREE_CHAIN)
	e2:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e2:SetRange(LOCATION_MZONE)
	e2:SetHintTiming(0,TIMINGS_CHECK_MONSTER_E|TIMING_MAIN_END)
	e2:SetCountLimit(1)
	e2:SetTarget(s.fustg)
	e2:SetOperation(s.fusop)
	c:RegisterEffect(e2)
end
s.listed_series={SET_ALIA_TERRA}
function s.matfilter(c,lc,sumtype,tp)
	return c:IsRace(RACE_ZOMBIE,lc,sumtype,tp) or c:IsSetCard(SET_ALIA_TERRA,lc,sumtype,tp)
end
function s.lcheck(g,lc,sumtype,tp)
	local a,b=g:GetFirst(),g:GetNext()
	if not b then return false end
	local at=function(x) return x:IsSetCard(SET_ALIA_TERRA,lc,sumtype,tp) end
	local z=function(x) return x:IsRace(RACE_ZOMBIE,lc,sumtype,tp) end
	return (at(a) and z(b)) or (at(b) and z(a))
end
function s.spfilter(c,e,tp)
	return c:IsFaceup() and c:IsRace(RACE_ZOMBIE) and c:IsMonster() and c:IsCanBeSpecialSummoned(e,0,tp,false,false)
end
function s.sptg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsLocation(LOCATION_REMOVED) and chkc:IsControler(tp) and s.spfilter(chkc,e,tp) end
	if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and Duel.IsExistingTarget(s.spfilter,tp,LOCATION_REMOVED,0,1,nil,e,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local g=Duel.SelectTarget(tp,s.spfilter,tp,LOCATION_REMOVED,0,1,1,nil,e,tp)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,g,1,0,0)
end
function s.spop(e,tp)
	local tc=Duel.GetFirstTarget()
	if tc:IsRelateToEffect(e) then Duel.SpecialSummon(tc,0,tp,tp,false,false,POS_FACEUP) end
end
--a Zombie Fusion Monster this card points to, which can be fused with some monster in the GY
function s.fieldfilter(fc,e,tp,lg)
	return lg:IsContains(fc) and fc:IsFaceup() and fc:IsControler(tp) and fc:IsRace(RACE_ZOMBIE) and fc:IsType(TYPE_FUSION) and fc:IsCanBeEffectTarget(e)
		and Duel.IsExistingMatchingCard(s.gyfilter,tp,LOCATION_GRAVE,0,1,nil,e,tp,fc)
end
function s.gyfilter(tc,e,tp,fc)
	if not (tc:IsMonster() and tc:IsAbleToRemove() and tc:IsCanBeEffectTarget(e)) then return false end
	local mg=Group.FromCards(fc,tc)
	return Duel.IsExistingMatchingCard(function(sc) return AceSoul.CanFuseWith(sc,e,tp,mg,fc) end,tp,LOCATION_EXTRA,0,1,nil)
end
function s.fustg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	local lg=e:GetHandler():GetLinkedGroup()
	if chkc then return false end
	if chk==0 then return Duel.IsExistingMatchingCard(s.fieldfilter,tp,LOCATION_MZONE,0,1,nil,e,tp,lg) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FMATERIAL)
	local fc=Duel.SelectMatchingCard(tp,s.fieldfilter,tp,LOCATION_MZONE,0,1,1,nil,e,tp,lg):GetFirst()
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FMATERIAL)
	local tc=Duel.SelectMatchingCard(tp,s.gyfilter,tp,LOCATION_GRAVE,0,1,1,nil,e,tp,fc):GetFirst()
	Duel.SetTargetCard(Group.FromCards(fc,tc))
	e:SetLabelObject(fc)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
	Duel.SetOperationInfo(0,CATEGORY_REMOVE,tc,1,0,0)
end
function s.fusop(e,tp)
	local g=Duel.GetTargetCards(e)
	if #g<2 then return end
	local fc=e:GetLabelObject()
	if not (g:IsContains(fc) and fc:IsFaceup() and fc:IsControler(tp) and fc:IsLocation(LOCATION_MZONE)) then return end
	if g:IsExists(Card.IsImmuneToEffect,1,nil,e) then return end
	AceSoul.FuseExact(e,tp,g,function(sc) return sc:IsRace(RACE_ZOMBIE) end)
end
