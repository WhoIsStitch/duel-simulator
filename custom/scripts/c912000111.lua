--Boogie Down Boogeyman
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	c:EnableReviveLimit()
	--2 "Boogie Down" monsters with different card types (Fusion, Synchro, Xyz, Link)
	Fusion.AddProcMixN(c,true,true,s.ffilter,2)
	--Must first be Fusion Summoned
	local e0=Effect.CreateEffect(c)
	e0:SetType(EFFECT_TYPE_SINGLE)
	e0:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e0:SetCode(EFFECT_SPSUMMON_CONDITION)
	e0:SetValue(aux.fuslimit)
	c:RegisterEffect(e0)
	--Unaffected by the effects of "Boogie Down Dance Floor"
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
	e1:SetCode(EFFECT_IMMUNE_EFFECT)
	e1:SetRange(LOCATION_MZONE)
	e1:SetValue(function(e,te) return te:GetHandler():IsCode(CARD_BOOGIE_DANCE_FLOOR) end)
	c:RegisterEffect(e1)
	--If this card is Fusion Summoned: put up to 3 Boogie Tokens on your opponent's field
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY)
	e2:SetCode(EVENT_SPSUMMON_SUCCESS)
	e2:SetCountLimit(1,{id,0})
	e2:SetCondition(function(e) return e:GetHandler():IsSummonType(SUMMON_TYPE_FUSION) end)
	e2:SetTarget(Boogie.TokenTarget(3))
	e2:SetOperation(Boogie.TokenOperation(3))
	c:RegisterEffect(e2)
	--When your opponent activates a card or effect (Quick Effect): negate the activation, and if you do, banish that card
	local e3=Effect.CreateEffect(c)
	e3:SetDescription(aux.Stringid(id,1))
	e3:SetCategory(CATEGORY_NEGATE+CATEGORY_REMOVE)
	e3:SetType(EFFECT_TYPE_QUICK_O)
	e3:SetProperty(EFFECT_FLAG_DAMAGE_STEP+EFFECT_FLAG_DAMAGE_CAL)
	e3:SetCode(EVENT_CHAINING)
	e3:SetRange(LOCATION_MZONE)
	e3:SetCountLimit(1,{id,1})
	e3:SetCondition(function(e,tp,eg,ep,ev,re,r,rp) return rp==1-tp and Duel.IsChainNegatable(ev) and not e:GetHandler():IsStatus(STATUS_BATTLE_DESTROYED) end)
	e3:SetTarget(s.negtg)
	e3:SetOperation(s.negop)
	c:RegisterEffect(e3)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE,CARD_BOOGIE_DANCE_FLOOR}
s.material_setcode={SET_BOOGIE_DOWN}
function s.ffilter(c,fc,sumtype,tp,sub,mg,sg)
	local t=Boogie.TypesOf(c)
	return c:IsSetCard(SET_BOOGIE_DOWN,fc,sumtype,tp) and t~=0
		and (not sg or not sg:IsExists(function(oc) return oc~=c and Boogie.TypesOf(oc)&t~=0 end,1,nil))
end
function s.negtg(e,tp,eg,ep,ev,re,r,rp,chk)
	local rc=re:GetHandler()
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_NEGATE,eg,1,0,0)
	if rc:IsRelateToEffect(re) and rc:IsAbleToRemove() then Duel.SetOperationInfo(0,CATEGORY_REMOVE,eg,1,0,0) end
end
function s.negop(e,tp,eg,ep,ev,re,r,rp)
	if Duel.NegateActivation(ev) and re:GetHandler():IsRelateToEffect(re) then
		Duel.Remove(eg,POS_FACEUP,REASON_EFFECT)
	end
end
